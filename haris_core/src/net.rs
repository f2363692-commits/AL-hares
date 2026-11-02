//! النقل عبر iroh: اتصال مباشر + اختراق NAT + مُرحّل احتياطي (FR-26).
//! هذه الوحدة تنقل بايتات فقط؛ التشفير والتوقيع في chat.rs فوقها.

use std::collections::HashMap;
use std::str::FromStr;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use iroh::endpoint::{Connection, RecvStream, SendStream, presets};
use iroh::{Endpoint, EndpointAddr, EndpointId, SecretKey};
use tokio::runtime::Runtime;
use tokio::sync::mpsc::UnboundedSender;
use tokio::time::{sleep, timeout};
use zeroize::Zeroizing;

use crate::error::{HarisError, Result};

pub const ALPN: &[u8] = b"alharis/chat/1";
/// الحد الأقصى للإطار الواحد.
pub const MAX_FRAME: usize = 1024 * 1024;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(20);
const PATH_POLL: Duration = Duration::from_secs(2);
/// أقصى ما ينتظره القفل؛ إغلاق الاتصالات قد يطول مع طرف بطيء.
const STOP_WAIT: Duration = Duration::from_secs(3);

/// أحداث النقل تصل للجسر عبر قناة واحدة.
#[derive(Debug)]
pub enum NetEvent {
    Incoming { conn_id: u64, hello: Vec<u8> },
    Frame { conn_id: u64, bytes: Vec<u8> },
    PathChanged { conn_id: u64, direct: bool },
    Closed { conn_id: u64 },
    Error { conn_id: u64, msg: String },
}

/// كل المهام الشبكية تعمل على هذا الـ runtime الخاص بالوحدة.
static RUNTIME: OnceLock<Runtime> = OnceLock::new();

/// هل بدأ runtime الشبكة؟ يُبنى عند أول استخدام للنقل فقط (NFR-04, NFR-12).
pub fn runtime_started() -> bool {
    RUNTIME.get().is_some()
}

fn runtime() -> Result<&'static Runtime> {
    if let Some(rt) = RUNTIME.get() {
        return Ok(rt);
    }
    let rt = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .map_err(|e| net_err(e.to_string()))?;
    Ok(RUNTIME.get_or_init(|| rt))
}

fn net_err(msg: impl Into<String>) -> HarisError {
    HarisError::Network(msg.into())
}

fn unreachable_peer() -> HarisError {
    net_err("تعذّر الوصول للطرف")
}

struct Conn {
    connection: Connection,
    send: Arc<tokio::sync::Mutex<SendStream>>,
}

#[derive(Clone)]
struct Shared {
    conns: Arc<Mutex<HashMap<u64, Conn>>>,
    next_id: Arc<AtomicU64>,
    events: UnboundedSender<NetEvent>,
}

impl Shared {
    fn emit(&self, event: NetEvent) {
        // القناة تُغلق فقط عند إيقاف الجلسة، فلا حاجة لمعالجة الفشل.
        let _ = self.events.send(event);
    }

    fn register(&self, connection: Connection, send: SendStream) -> u64 {
        let conn_id = self.next_id.fetch_add(1, Ordering::Relaxed);
        if let Ok(mut conns) = self.conns.lock() {
            conns.insert(
                conn_id,
                Conn {
                    connection,
                    send: Arc::new(tokio::sync::Mutex::new(send)),
                },
            );
        }
        conn_id
    }

    fn remove(&self, conn_id: u64) -> Option<Conn> {
        self.conns.lock().ok()?.remove(&conn_id)
    }

    /// يبدأ قراءة الإطارات ومراقبة المسار لاتصال مسجَّل.
    fn spawn_tasks(&self, conn_id: u64, connection: Connection, mut recv: RecvStream) {
        let shared = self.clone();
        let watched = connection.clone();
        tokio::spawn(async move {
            while let Ok(bytes) = read_frame(&mut recv).await {
                shared.emit(NetEvent::Frame { conn_id, bytes });
            }
            shared.remove(conn_id);
            shared.emit(NetEvent::Closed { conn_id });
        });
        let shared = self.clone();
        tokio::spawn(async move {
            let mut last = None;
            loop {
                let direct = selected_is_direct(&watched);
                if direct.is_some() && direct != last {
                    last = direct;
                    if let Some(direct) = direct {
                        shared.emit(NetEvent::PathChanged { conn_id, direct });
                    }
                }
                tokio::select! {
                    _ = watched.closed() => break,
                    _ = sleep(PATH_POLL) => {}
                }
            }
        });
    }
}

/// هل المسار المختار حاليًا مباشر (IP) لا عبر مُرحّل؟
fn selected_is_direct(connection: &Connection) -> Option<bool> {
    connection
        .paths()
        .iter()
        .find(|p| p.is_selected())
        .map(|p| p.is_ip())
}

async fn write_frame(send: &mut SendStream, bytes: &[u8]) -> Result<()> {
    if bytes.len() > MAX_FRAME {
        return Err(HarisError::InvalidInput("الرسالة كبيرة جدًا".to_string()));
    }
    let len = (bytes.len() as u32).to_be_bytes();
    send.write_all(&len)
        .await
        .map_err(|e| net_err(e.to_string()))?;
    send.write_all(bytes)
        .await
        .map_err(|e| net_err(e.to_string()))
}

async fn read_frame(recv: &mut RecvStream) -> Result<Vec<u8>> {
    let mut len = [0u8; 4];
    recv.read_exact(&mut len)
        .await
        .map_err(|e| net_err(e.to_string()))?;
    let len = u32::from_be_bytes(len) as usize;
    if len > MAX_FRAME {
        return Err(HarisError::InvalidFormat);
    }
    let mut bytes = vec![0u8; len];
    recv.read_exact(&mut bytes)
        .await
        .map_err(|e| net_err(e.to_string()))?;
    Ok(bytes)
}

/// عنوان الاتصال الناتج عن هوية النقل، بلا أي اتصال شبكي.
pub fn address_of(secret: &Zeroizing<[u8; 32]>) -> String {
    SecretKey::from_bytes(secret).public().to_string()
}

/// عقدة النقل: endpoint واحد واتصالات متعددة.
pub struct Node {
    endpoint: Endpoint,
    shared: Shared,
}

impl Node {
    /// يبدأ عقدة بإعداد n0 الافتراضي (اكتشاف + مُرحّلات)، بهوية نقل ثابتة.
    pub fn start(secret: &Zeroizing<[u8; 32]>, events: UnboundedSender<NetEvent>) -> Result<Self> {
        let key = SecretKey::from_bytes(secret);
        let endpoint = runtime()?.block_on(async {
            Endpoint::builder(presets::N0)
                .secret_key(key)
                .alpns(vec![ALPN.to_vec()])
                .bind()
                .await
                .map_err(|e| net_err(e.to_string()))
        })?;
        Self::with_endpoint(endpoint, events)
    }

    fn with_endpoint(endpoint: Endpoint, events: UnboundedSender<NetEvent>) -> Result<Self> {
        let shared = Shared {
            conns: Arc::new(Mutex::new(HashMap::new())),
            next_id: Arc::new(AtomicU64::new(1)),
            events,
        };
        let node = Node {
            endpoint: endpoint.clone(),
            shared: shared.clone(),
        };
        runtime()?.spawn(accept_loop(endpoint, shared));
        Ok(node)
    }

    /// عنوان الاتصال: EndpointId نصيًا.
    pub fn endpoint_id(&self) -> String {
        self.endpoint.id().to_string()
    }

    /// ينتظر حتى يصبح الجهاز قابلًا للوصول عبر المُرحّل؛ false عند انتهاء المهلة
    /// أو إيقاف العقدة، فلا يبقي القفل الحالة والمفاتيح في الذاكرة (FR-32).
    pub fn wait_online(&self, limit: Duration) -> Result<bool> {
        let endpoint = self.endpoint.clone();
        Ok(runtime()?.block_on(async move {
            tokio::select! {
                online = timeout(limit, endpoint.online()) => online.is_ok(),
                _ = endpoint.closed() => false,
            }
        }))
    }

    /// يتصل بعنوان، يرسل hello ويعيد ack. مهلة 20 ثانية ← تعذّر الوصول للطرف.
    pub fn connect(&self, endpoint_id: &str, hello: &[u8]) -> Result<(u64, Vec<u8>)> {
        let id = EndpointId::from_str(endpoint_id.trim())
            .map_err(|_| HarisError::InvalidInput("عنوان الاتصال غير صالح".to_string()))?;
        self.connect_addr(EndpointAddr::from(id), hello)
    }

    fn connect_addr(&self, addr: EndpointAddr, hello: &[u8]) -> Result<(u64, Vec<u8>)> {
        let endpoint = self.endpoint.clone();
        let shared = self.shared.clone();
        let hello = hello.to_vec();
        runtime()?.block_on(async move {
            timeout(CONNECT_TIMEOUT, async move {
                let connection = endpoint
                    .connect(addr, ALPN)
                    .await
                    .map_err(|_| unreachable_peer())?;
                let (mut send, mut recv) =
                    connection.open_bi().await.map_err(|_| unreachable_peer())?;
                write_frame(&mut send, &hello).await?;
                let ack = read_frame(&mut recv)
                    .await
                    .map_err(|_| net_err("رفض الطرف الاتصال"))?;
                let conn_id = shared.register(connection.clone(), send);
                shared.spawn_tasks(conn_id, connection, recv);
                Ok((conn_id, ack))
            })
            .await
            .map_err(|_| unreachable_peer())?
        })
    }

    /// يرسل إطارًا على اتصال قائم.
    pub fn send(&self, conn_id: u64, bytes: &[u8]) -> Result<()> {
        let send = self
            .shared
            .conns
            .lock()
            .map_err(|_| net_err("تعذّر الإرسال"))?
            .get(&conn_id)
            .map(|c| c.send.clone())
            .ok_or_else(|| net_err("الاتصال مغلق"))?;
        runtime()?.block_on(async move {
            let mut send = send.lock().await;
            write_frame(&mut send, bytes).await
        })
    }

    /// المسار الحالي للاتصال.
    pub fn is_direct(&self, conn_id: u64) -> Option<bool> {
        let conns = self.shared.conns.lock().ok()?;
        selected_is_direct(&conns.get(&conn_id)?.connection)
    }

    /// يغلق اتصالًا واحدًا.
    pub fn close(&self, conn_id: u64) {
        if let Some(conn) = self.shared.remove(conn_id) {
            conn.connection.close(0u32.into(), b"bye");
        }
    }

    /// يغلق الـ endpoint وكل اتصالاته.
    pub fn stop(&self) -> Result<()> {
        if let Ok(mut conns) = self.shared.conns.lock() {
            for (_, conn) in conns.drain() {
                conn.connection.close(0u32.into(), b"bye");
            }
        }
        // الإغلاق يكتمل في مهمة مستقلة: لا نقطعه عند انتهاء المهلة، فقطعه يؤخر
        // تحرير مقابس UDP، وهي لا تُغلق إلا بتحرير كل نسخ endpoint (FR-32).
        let endpoint = self.endpoint.clone();
        let runtime = runtime()?;
        let closing = runtime.spawn(async move { endpoint.close().await });
        runtime.block_on(async move {
            let _ = timeout(STOP_WAIT, closing).await;
        });
        Ok(())
    }
}

/// حلقة الاستقبال: أول إطار على كل اتصال وارد هو hello.
async fn accept_loop(endpoint: Endpoint, shared: Shared) {
    while let Some(incoming) = endpoint.accept().await {
        let shared = shared.clone();
        tokio::spawn(async move {
            let Ok(connection) = incoming.await else {
                return;
            };
            let first = timeout(CONNECT_TIMEOUT, async {
                let (send, mut recv) = connection
                    .accept_bi()
                    .await
                    .map_err(|e| net_err(e.to_string()))?;
                let hello = read_frame(&mut recv).await?;
                Ok::<_, HarisError>((send, recv, hello))
            })
            .await;
            let Ok(Ok((send, recv, hello))) = first else {
                connection.close(1u32.into(), b"no hello");
                return;
            };
            let conn_id = shared.register(connection.clone(), send);
            // الجسر يردّ بـ ack أو يغلق قبل وصول أي إطار آخر.
            shared.emit(NetEvent::Incoming { conn_id, hello });
            shared.spawn_tasks(conn_id, connection, recv);
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::crypto::random_bytes;
    use tokio::sync::mpsc::{UnboundedReceiver, unbounded_channel};

    /// عقدة محلية بلا مُرحّل ولا اكتشاف، حتى لا يحتاج الاختبار إنترنت.
    fn local_node() -> (Node, UnboundedReceiver<NetEvent>) {
        let (tx, rx) = unbounded_channel();
        let secret = SecretKey::from_bytes(&random_bytes::<32>());
        let endpoint = runtime()
            .unwrap()
            .block_on(async {
                Endpoint::builder(presets::Minimal)
                    .secret_key(secret)
                    .alpns(vec![ALPN.to_vec()])
                    .bind()
                    .await
            })
            .unwrap();
        (Node::with_endpoint(endpoint, tx).unwrap(), rx)
    }

    fn next_event(rx: &mut UnboundedReceiver<NetEvent>) -> NetEvent {
        runtime().unwrap().block_on(async {
            timeout(Duration::from_secs(20), rx.recv())
                .await
                .expect("لم يصل حدث")
                .expect("أُغلقت القناة")
        })
    }

    /// حدث غير المسار، فتغيّر المسار قد يصل في أي لحظة.
    fn next_data_event(rx: &mut UnboundedReceiver<NetEvent>) -> NetEvent {
        loop {
            match next_event(rx) {
                NetEvent::PathChanged { .. } => {}
                other => return other,
            }
        }
    }

    #[test]
    fn two_endpoints_exchange_100_frames_and_close_cleanly() {
        let (server, mut server_rx) = local_node();
        let (client, mut client_rx) = local_node();
        let addr = runtime()
            .unwrap()
            .block_on(async { server.endpoint.addr() });

        // الخادم يرد ack من خيط آخر لأن connect يحجب حتى وصوله.
        let handshake = std::thread::scope(|scope| {
            let responder = scope.spawn(|| {
                let NetEvent::Incoming { conn_id, hello } = next_data_event(&mut server_rx) else {
                    panic!("المتوقع Incoming");
                };
                assert_eq!(hello, b"hello");
                server.send(conn_id, b"ack").unwrap();
                conn_id
            });
            let (client_conn, ack) = client.connect_addr(addr, b"hello").unwrap();
            assert_eq!(ack, b"ack");
            (client_conn, responder.join().unwrap())
        });
        let (client_conn, server_conn) = handshake;

        for i in 0..100u32 {
            let bytes = i.to_be_bytes();
            client.send(client_conn, &bytes).unwrap();
            let NetEvent::Frame {
                conn_id,
                bytes: got,
            } = next_data_event(&mut server_rx)
            else {
                panic!("المتوقع Frame");
            };
            assert_eq!(conn_id, server_conn);
            assert_eq!(got, bytes);
            server.send(server_conn, &got).unwrap();
            let NetEvent::Frame { bytes: echo, .. } = next_data_event(&mut client_rx) else {
                panic!("المتوقع Frame");
            };
            assert_eq!(echo, bytes);
        }

        client.close(client_conn);
        assert!(matches!(
            next_data_event(&mut server_rx),
            NetEvent::Closed { .. }
        ));
        assert!(client.send(client_conn, b"x").is_err());
        client.stop().unwrap();
        server.stop().unwrap();
    }

    /// القفل لا ينتظر انتهاء مهلة الاتصال، فالحالة والمفاتيح تُمحى فورًا (FR-32).
    #[test]
    fn stop_wakes_a_pending_wait_online() {
        // عقدة بلا مُرحّل: wait_online لا ينتهي من تلقاء نفسه.
        let (node, _rx) = local_node();
        let start = std::time::Instant::now();
        std::thread::scope(|scope| {
            let waiter = scope.spawn(|| node.wait_online(Duration::from_secs(30)));
            std::thread::sleep(Duration::from_millis(200));
            node.stop().unwrap();
            assert!(!waiter.join().unwrap().unwrap());
        });
        assert!(
            start.elapsed() < Duration::from_secs(10),
            "{:?}",
            start.elapsed()
        );
    }

    #[test]
    fn unknown_connection_is_rejected() {
        let (node, _rx) = local_node();
        assert!(node.send(99, b"x").is_err());
        node.stop().unwrap();
    }

    #[test]
    fn address_matches_running_node() {
        let secret = Zeroizing::new(random_bytes::<32>());
        let key = SecretKey::from_bytes(&secret);
        assert_eq!(address_of(&secret), key.public().to_string());
    }

    #[test]
    fn bad_address_is_explained() {
        let (node, _rx) = local_node();
        assert!(matches!(
            node.connect("not-an-id", b"h"),
            Err(HarisError::InvalidInput(_))
        ));
        node.stop().unwrap();
    }
}
