//! الجسر: المحادثة المباشرة بين جهازين بلا خادم (UC-09).

use std::collections::HashMap;
use std::sync::{Arc, Mutex, Weak};
use std::time::Duration;

use flutter_rust_bridge::frb;
use haris_core::chat::{self, ChatSession};
use haris_core::error::HarisError;
use haris_core::net::{self, NetEvent, Node};
use haris_core::rsa::{RsaPrivateKey, RsaPublicKey};
use haris_core::{keys, store};

use crate::frb_generated::StreamSink;

use super::session::UnlockedKey;

/// نوع حدث المحادثة.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum ChatEventKind {
    Connected,
    Message,
    Path,
    Closed,
    Rejected,
    Error,
}

/// حدث واحد لـ Dart؛ الحقول حسب النوع.
#[derive(Clone)]
pub struct ChatEvent {
    pub kind: ChatEventKind,
    pub conn_id: u64,
    pub contact_id: Option<i64>,
    pub message: Option<ChatMessage>,
    pub direct: Option<bool>,
    pub text: Option<String>,
}

#[derive(Clone)]
pub struct ChatMessage {
    pub id: String,
    pub direction: String,
    pub sent_at: String,
    pub body: String,
    pub verified: bool,
}

pub struct ChatContact {
    pub contact_id: i64,
    pub display_name: String,
    pub fingerprint: String,
    pub verified: bool,
    pub endpoint_id: Option<String>,
    pub conversation_id: Option<i64>,
    pub last_message_at: Option<String>,
}

struct LiveConn {
    session: ChatSession,
    contact_id: i64,
    conversation_id: i64,
    verified: bool,
}

/// حالة المحادثة في الذاكرة؛ تُمحى عند قفل الجلسة.
struct ChatState {
    node: Node,
    me: RsaPrivateKey,
    storage: haris_core::zeroize::Zeroizing<[u8; 32]>,
    conns: Mutex<HashMap<u64, LiveConn>>,
    /// إطارات سبقت اكتمال تسجيل الاتصال عند المبادر.
    early: Mutex<HashMap<u64, Vec<Vec<u8>>>>,
}

static STATE: Mutex<Option<Arc<ChatState>>> = Mutex::new(None);
static SINK: Mutex<Option<StreamSink<ChatEvent>>> = Mutex::new(None);

fn state() -> anyhow::Result<Arc<ChatState>> {
    STATE
        .lock()
        .map_err(|_| anyhow::anyhow!("تعذّر الوصول لحالة المحادثة"))?
        .clone()
        .ok_or_else(|| anyhow::anyhow!("المحادثة غير مفعّلة"))
}

fn emit(event: ChatEvent) {
    if let Ok(sink) = SINK.lock() {
        if let Some(sink) = sink.as_ref() {
            let _ = sink.add(event);
        }
    }
}

fn event(kind: ChatEventKind, conn_id: u64) -> ChatEvent {
    ChatEvent {
        kind,
        conn_id,
        contact_id: None,
        message: None,
        direct: None,
        text: None,
    }
}

/// يربط سيل الأحداث بـ Dart؛ يُستدعى مرة قبل chat_start.
pub fn chat_events(sink: StreamSink<ChatEvent>) -> anyhow::Result<()> {
    *SINK
        .lock()
        .map_err(|_| anyhow::anyhow!("تعذّر ربط الأحداث"))? = Some(sink);
    Ok(())
}

/// عنوان اتصالي؛ يُحسب محليًا دون أي اتصال شبكي (NFR-12).
pub fn chat_my_address(key: &UnlockedKey) -> anyhow::Result<String> {
    Ok(net::address_of(&chat::transport_key(&key.private)?))
}

/// يبدأ النقل ويعيد عنواني. تُفتح الشبكة هنا فقط (NFR-04).
pub fn chat_start(key: &UnlockedKey) -> anyhow::Result<String> {
    let mut slot = STATE
        .lock()
        .map_err(|_| anyhow::anyhow!("تعذّر الوصول لحالة المحادثة"))?;
    if let Some(existing) = slot.as_ref() {
        return Ok(existing.node.endpoint_id());
    }
    let secret = chat::transport_key(&key.private)?;
    let storage = chat::storage_key(&key.private)?;
    let (tx, rx) = tokio_channel();
    let node = Node::start(&secret, tx)?;
    let id = node.endpoint_id();
    let shared = Arc::new(ChatState {
        node,
        me: key.private.clone(),
        storage,
        conns: Mutex::new(HashMap::new()),
        early: Mutex::new(HashMap::new()),
    });
    // مرجع ضعيف حتى تُمحى الحالة والمفاتيح فور إيقاف المحادثة.
    let weak = Arc::downgrade(&shared);
    std::thread::spawn(move || pump(rx, weak));
    *slot = Some(shared);
    Ok(id)
}

fn tokio_channel() -> (
    haris_core::tokio::sync::mpsc::UnboundedSender<NetEvent>,
    haris_core::tokio::sync::mpsc::UnboundedReceiver<NetEvent>,
) {
    haris_core::tokio::sync::mpsc::unbounded_channel()
}

/// خيط معالجة أحداث النقل: عمليات RSA لا تعطل شبكة iroh.
fn pump(mut rx: haris_core::tokio::sync::mpsc::UnboundedReceiver<NetEvent>, weak: Weak<ChatState>) {
    while let Some(net_event) = rx.blocking_recv() {
        let Some(state) = weak.upgrade() else { break };
        match net_event {
            NetEvent::Incoming { conn_id, hello } => handle_incoming(&state, conn_id, &hello),
            NetEvent::Frame { conn_id, bytes } => handle_frame(&state, conn_id, &bytes),
            NetEvent::PathChanged { conn_id, direct } => {
                let mut e = event(ChatEventKind::Path, conn_id);
                e.direct = Some(direct);
                emit(e);
            }
            NetEvent::Closed { conn_id } => {
                if let Ok(mut conns) = state.conns.lock() {
                    conns.remove(&conn_id);
                }
                emit(event(ChatEventKind::Closed, conn_id));
            }
            NetEvent::Error { conn_id, msg } => {
                let mut e = event(ChatEventKind::Error, conn_id);
                e.text = Some(msg);
                emit(e);
            }
        }
    }
}

fn reject(state: &ChatState, conn_id: u64, reason: &str) {
    let _ = store::audit("CHAT_REJECT", "failure", None);
    state.node.close(conn_id);
    let mut e = event(ChatEventKind::Rejected, conn_id);
    e.text = Some(reason.to_string());
    emit(e);
}

/// اتصال وارد: يُقبل من جهات الاتصال فقط (FR-26).
fn handle_incoming(state: &ChatState, conn_id: u64, hello: &[u8]) {
    let contact = chat::hello_sender(hello)
        .and_then(|fp| store::contact_by_fingerprint(&keys::fingerprint_hex(fp)));
    let Ok(Some(contact)) = contact else {
        reject(state, conn_id, "رُفض اتصال من طرف غير موجود في جهات الاتصال");
        return;
    };
    let accepted = keys::parse_public_pem(&contact.public_key_pem).and_then(|peer| {
        let (session, ack) = chat::accept(&state.me, &peer, hello)?;
        state.node.send(conn_id, &ack)?;
        let conversation_id = store::conversation_get_or_create(contact.contact_id)?;
        Ok((session, conversation_id))
    });
    match accepted {
        Ok((session, conversation_id)) => {
            register(
                state,
                conn_id,
                session,
                contact.contact_id,
                conversation_id,
                contact.verified,
            );
            let _ = store::audit("CHAT_SESSION", "success", None);
            let mut e = event(ChatEventKind::Connected, conn_id);
            e.contact_id = Some(contact.contact_id);
            e.direct = state.node.is_direct(conn_id);
            emit(e);
        }
        Err(err) => reject(state, conn_id, &err.to_string()),
    }
}

fn register(
    state: &ChatState,
    conn_id: u64,
    session: ChatSession,
    contact_id: i64,
    conversation_id: i64,
    verified: bool,
) {
    if let Ok(mut conns) = state.conns.lock() {
        conns.insert(
            conn_id,
            LiveConn {
                session,
                contact_id,
                conversation_id,
                verified,
            },
        );
    }
}

/// إطار وارد: فك وتحقق ثم حفظ مشفّر ثم عرض (FR-27, FR-29).
fn handle_frame(state: &ChatState, conn_id: u64, bytes: &[u8]) {
    let Ok(mut conns) = state.conns.lock() else {
        return;
    };
    let Some(live) = conns.get_mut(&conn_id) else {
        // المبادر لم يكمل تسجيل الجلسة بعد.
        if let Ok(mut early) = state.early.lock() {
            early.entry(conn_id).or_default().push(bytes.to_vec());
        }
        return;
    };
    let result = live.session.decrypt(bytes).and_then(|msg| {
        let sent_at = chat::ts_to_rfc3339(msg.ts);
        chat::save_message(
            &state.storage,
            live.conversation_id,
            &msg.id,
            "received",
            &sent_at,
            &msg.body,
            live.verified,
        )?;
        Ok(ChatMessage {
            id: msg.id,
            direction: "received".to_string(),
            sent_at,
            body: msg.body,
            verified: live.verified,
        })
    });
    match result {
        Ok(message) => {
            let mut e = event(ChatEventKind::Message, conn_id);
            e.contact_id = Some(live.contact_id);
            e.message = Some(message);
            e.direct = state.node.is_direct(conn_id);
            emit(e);
        }
        Err(err) => {
            // الرفض بلا أي جزء من المحتوى (NFR-03).
            let _ = store::audit("CHAT_REJECT", "failure", None);
            let mut e = event(ChatEventKind::Rejected, conn_id);
            e.contact_id = Some(live.contact_id);
            e.text = Some(err.to_string());
            emit(e);
        }
    }
}

/// الاتصال بجهة اتصال: hello ثم انتظار ack والتحقق منه (FR-26).
pub fn chat_connect(contact_id: i64) -> anyhow::Result<u64> {
    let state = state()?;
    let contact = store::contact_get(contact_id)?
        .ok_or_else(|| HarisError::InvalidInput("جهة الاتصال غير موجودة".to_string()))?;
    let endpoint = contact
        .endpoint_id
        .clone()
        .ok_or_else(|| HarisError::InvalidInput("لم يُحفظ عنوان اتصال لهذه الجهة".to_string()))?;
    let peer: RsaPublicKey = keys::parse_public_pem(&contact.public_key_pem)?;
    let (session, hello) = chat::initiate(&state.me, &peer)?;
    // أول اتصال بعد البدء يحتاج المُرحّل جاهزًا؛ بدونه يبقى الاتصال المباشر ممكنًا.
    state.node.wait_online(Duration::from_secs(10))?;
    let connected = state.node.connect(&endpoint, &hello);
    let (conn_id, ack) = match connected {
        Ok(pair) => pair,
        Err(err) => {
            store::audit("CHAT_SESSION", "failure", None)?;
            return Err(err.into());
        }
    };
    if let Err(err) = chat::confirm(&session, &ack) {
        // الطرف الذي ردّ لا يملك مفتاح جهة الاتصال.
        store::audit("CHAT_REJECT", "failure", None)?;
        state.node.close(conn_id);
        return Err(err.into());
    }
    let conversation_id = store::conversation_get_or_create(contact_id)?;
    register(
        &state,
        conn_id,
        session,
        contact_id,
        conversation_id,
        contact.verified,
    );
    store::audit("CHAT_SESSION", "success", None)?;
    let pending = state
        .early
        .lock()
        .ok()
        .and_then(|mut early| early.remove(&conn_id));
    for frame in pending.unwrap_or_default() {
        handle_frame(&state, conn_id, &frame);
    }
    Ok(conn_id)
}

/// تشفير رسالة وحفظها وإرسالها.
pub fn chat_send(conn_id: u64, body: String) -> anyhow::Result<ChatMessage> {
    let state = state()?;
    let (frame, id, ts, conversation_id, verified) = {
        let mut conns = state
            .conns
            .lock()
            .map_err(|_| anyhow::anyhow!("تعذّر الإرسال"))?;
        let live = conns
            .get_mut(&conn_id)
            .ok_or_else(|| anyhow::anyhow!("الاتصال مغلق"))?;
        let (frame, id, ts) = live.session.encrypt(&body)?;
        (frame, id, ts, live.conversation_id, live.verified)
    };
    state.node.send(conn_id, &frame)?;
    let sent_at = chat::ts_to_rfc3339(ts);
    chat::save_message(
        &state.storage,
        conversation_id,
        &id,
        "sent",
        &sent_at,
        &body,
        verified,
    )?;
    Ok(ChatMessage {
        id,
        direction: "sent".to_string(),
        sent_at,
        body,
        verified,
    })
}

/// المسار الحالي: مباشر أو عبر مُرحّل؛ null إن لم يُحسم بعد.
pub fn chat_is_direct(conn_id: u64) -> anyhow::Result<Option<bool>> {
    Ok(state()?.node.is_direct(conn_id))
}

pub fn chat_close(conn_id: u64) -> anyhow::Result<()> {
    let state = state()?;
    state.node.close(conn_id);
    state
        .conns
        .lock()
        .map_err(|_| anyhow::anyhow!("تعذّر الإغلاق"))?
        .remove(&conn_id);
    Ok(())
}

/// قفل الجلسة: إغلاق كل الاتصالات ومحو المفاتيح من الذاكرة.
pub fn chat_stop() -> anyhow::Result<()> {
    let taken = STATE
        .lock()
        .map_err(|_| anyhow::anyhow!("تعذّر الوصول لحالة المحادثة"))?
        .take();
    if let Some(state) = taken {
        state.node.stop()?;
    }
    Ok(())
}

/// جهات الاتصال مع حالة محادثاتها (FR-28).
pub fn list_chat_contacts() -> anyhow::Result<Vec<ChatContact>> {
    let conversations = store::conversation_list()?;
    Ok(store::contact_list()?
        .into_iter()
        .map(|c| {
            let conversation = conversations.iter().find(|x| x.contact_id == c.contact_id);
            ChatContact {
                contact_id: c.contact_id,
                display_name: c.display_name,
                fingerprint: keys::group_fingerprint(&c.fingerprint),
                verified: c.verified,
                endpoint_id: c.endpoint_id,
                conversation_id: conversation.map(|x| x.conversation_id),
                last_message_at: conversation.and_then(|x| x.last_message_at.clone()),
            }
        })
        .collect())
}

/// تحميل رسائل المحادثة وفكها (FR-29).
pub fn load_messages(key: &UnlockedKey, contact_id: i64) -> anyhow::Result<Vec<ChatMessage>> {
    let Some(conversation_id) = store::conversation_find(contact_id)? else {
        return Ok(Vec::new());
    };
    let storage = chat::storage_key(&key.private)?;
    Ok(chat::load_conversation(&storage, conversation_id)?
        .into_iter()
        .map(|m| ChatMessage {
            id: m.id,
            direction: m.direction,
            sent_at: m.sent_at,
            body: m.body,
            verified: m.verified,
        })
        .collect())
}

pub fn delete_conversation(contact_id: i64) -> anyhow::Result<()> {
    if let Some(conversation_id) = store::conversation_find(contact_id)? {
        chat::delete_conversation(conversation_id)?;
    }
    Ok(())
}

#[frb(sync)]
pub fn validate_endpoint(endpoint_id: String) -> bool {
    let id = endpoint_id.trim();
    id.len() == 64 && id.chars().all(|c| c.is_ascii_hexdigit())
}

pub fn set_contact_endpoint(contact_id: i64, endpoint_id: Option<String>) -> anyhow::Result<()> {
    let cleaned = endpoint_id.map(|e| e.trim().to_string());
    Ok(chat::set_contact_endpoint(contact_id, cleaned.as_deref())?)
}
