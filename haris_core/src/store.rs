//! AuditLog: قاعدة SQLite للمفاتيح وجهات الاتصال والمحادثات والسجل والإعدادات (Table 3-24).

use std::sync::{Mutex, MutexGuard, OnceLock};

use chrono::Utc;
use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::error::{HarisError, Result};

static CONN: OnceLock<Mutex<Option<Connection>>> = OnceLock::new();

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS key_pair (
  key_id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_name TEXT NOT NULL,
  key_bits INTEGER NOT NULL CHECK (key_bits IN (2048, 3072, 4096)),
  public_key_pem TEXT NOT NULL,
  private_key_pem_enc TEXT NOT NULL,
  fingerprint TEXT NOT NULL UNIQUE,
  is_primary INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS contact (
  contact_id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL,
  public_key_pem TEXT NOT NULL,
  key_bits INTEGER NOT NULL,
  fingerprint TEXT NOT NULL UNIQUE,
  verified INTEGER NOT NULL DEFAULT 0,
  verified_at TEXT,
  imported_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conversation (
  conversation_id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id INTEGER NOT NULL REFERENCES contact(contact_id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  last_message_at TEXT
);
CREATE TABLE IF NOT EXISTS chat_message (
  message_id TEXT PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES conversation(conversation_id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('sent', 'received')),
  sent_at TEXT NOT NULL,
  body_ciphertext BLOB NOT NULL,
  body_nonce BLOB NOT NULL,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified', 'unverified'))
);
CREATE TABLE IF NOT EXISTS audit_log (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  occurred_at TEXT NOT NULL,
  operation_type TEXT NOT NULL,
  status TEXT NOT NULL,
  file_sha256 TEXT
);
CREATE TABLE IF NOT EXISTS setting (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
";

fn db_err(e: rusqlite::Error) -> HarisError {
    HarisError::Storage(e.to_string())
}

fn now() -> String {
    Utc::now().to_rfc3339()
}

/// فتح القاعدة وإنشاء الجداول؛ استدعاء ثانٍ يستبدل الاتصال.
pub fn open(db_path: &str) -> Result<()> {
    let conn = Connection::open(db_path).map_err(db_err)?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")
        .map_err(db_err)?;
    conn.execute_batch(SCHEMA).map_err(db_err)?;
    migrate(&conn).map_err(db_err)?;
    let slot = CONN.get_or_init(|| Mutex::new(None));
    *lock(slot)? = Some(conn);
    Ok(())
}

/// تعديل على Table 3-24: عمود عنوان الاتصال، للقواعد المنشأة قبل المحادثة.
fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    let has_column: i64 = conn.query_row(
        "SELECT COUNT(*) FROM pragma_table_info('contact') WHERE name = 'endpoint_id'",
        [],
        |r| r.get(0),
    )?;
    if has_column == 0 {
        conn.execute_batch("ALTER TABLE contact ADD COLUMN endpoint_id TEXT;")?;
    }
    Ok(())
}

fn lock(slot: &Mutex<Option<Connection>>) -> Result<MutexGuard<'_, Option<Connection>>> {
    slot.lock()
        .map_err(|_| HarisError::Storage("القاعدة مقفلة".to_string()))
}

fn with<T>(f: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> Result<T> {
    let not_open = || HarisError::Storage("القاعدة غير مفتوحة".to_string());
    let slot = CONN.get().ok_or_else(not_open)?;
    let guard = lock(slot)?;
    let conn = guard.as_ref().ok_or_else(not_open)?;
    f(conn).map_err(db_err)
}

// ---------- key_pair ----------

#[derive(Debug, Clone)]
pub struct KeyRow {
    pub key_id: i64,
    pub owner_name: String,
    pub key_bits: u32,
    pub public_key_pem: String,
    pub private_key_pem_enc: String,
    pub fingerprint: String,
    pub is_primary: bool,
    pub created_at: String,
}

const KEY_COLS: &str = "key_id, owner_name, key_bits, public_key_pem, private_key_pem_enc, fingerprint, is_primary, created_at";

fn key_row(r: &Row) -> rusqlite::Result<KeyRow> {
    Ok(KeyRow {
        key_id: r.get(0)?,
        owner_name: r.get(1)?,
        key_bits: r.get(2)?,
        public_key_pem: r.get(3)?,
        private_key_pem_enc: r.get(4)?,
        fingerprint: r.get(5)?,
        is_primary: r.get(6)?,
        created_at: r.get(7)?,
    })
}

/// إضافة مفتاح؛ أول مفتاح يصبح الأساسي تلقائيًا.
pub fn key_insert(
    owner_name: &str,
    key_bits: u32,
    public_key_pem: &str,
    private_key_pem_enc: &str,
    fingerprint: &str,
) -> Result<KeyRow> {
    with(|c| {
        let count: i64 = c.query_row("SELECT COUNT(*) FROM key_pair", [], |r| r.get(0))?;
        c.execute(
            "INSERT INTO key_pair (owner_name, key_bits, public_key_pem, private_key_pem_enc, fingerprint, is_primary, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![owner_name, key_bits, public_key_pem, private_key_pem_enc, fingerprint, count == 0, now()],
        )?;
        let id = c.last_insert_rowid();
        c.query_row(
            &format!("SELECT {KEY_COLS} FROM key_pair WHERE key_id = ?1"),
            [id],
            key_row,
        )
    })
}

pub fn key_list() -> Result<Vec<KeyRow>> {
    with(|c| {
        let mut st = c.prepare(&format!(
            "SELECT {KEY_COLS} FROM key_pair ORDER BY is_primary DESC, key_id"
        ))?;
        st.query_map([], key_row)?.collect()
    })
}

pub fn key_get(key_id: i64) -> Result<Option<KeyRow>> {
    with(|c| {
        c.query_row(
            &format!("SELECT {KEY_COLS} FROM key_pair WHERE key_id = ?1"),
            [key_id],
            key_row,
        )
        .optional()
    })
}

pub fn key_primary() -> Result<Option<KeyRow>> {
    with(|c| {
        c.query_row(
            &format!("SELECT {KEY_COLS} FROM key_pair WHERE is_primary = 1 LIMIT 1"),
            [],
            key_row,
        )
        .optional()
    })
}

pub fn key_set_primary(key_id: i64) -> Result<()> {
    with(|c| {
        c.execute_batch("BEGIN;")?;
        c.execute("UPDATE key_pair SET is_primary = 0", [])?;
        c.execute(
            "UPDATE key_pair SET is_primary = 1 WHERE key_id = ?1",
            [key_id],
        )?;
        c.execute_batch("COMMIT;")
    })
}

/// حذف مفتاح؛ إن كان الأساسي يُرقّى أقدم مفتاح متبقٍ.
pub fn key_delete(key_id: i64) -> Result<()> {
    with(|c| {
        c.execute("DELETE FROM key_pair WHERE key_id = ?1", [key_id])?;
        let has_primary: i64 = c.query_row(
            "SELECT COUNT(*) FROM key_pair WHERE is_primary = 1",
            [],
            |r| r.get(0),
        )?;
        if has_primary == 0 {
            c.execute(
                "UPDATE key_pair SET is_primary = 1 WHERE key_id = (SELECT MIN(key_id) FROM key_pair)",
                [],
            )?;
        }
        Ok(())
    })
}

pub fn key_update_private(key_id: i64, private_key_pem_enc: &str) -> Result<()> {
    with(|c| {
        c.execute(
            "UPDATE key_pair SET private_key_pem_enc = ?2 WHERE key_id = ?1",
            params![key_id, private_key_pem_enc],
        )
        .map(|_| ())
    })
}

// ---------- contact ----------

#[derive(Debug, Clone)]
pub struct ContactRow {
    pub contact_id: i64,
    pub display_name: String,
    pub public_key_pem: String,
    pub key_bits: u32,
    pub fingerprint: String,
    pub verified: bool,
    pub verified_at: Option<String>,
    pub imported_at: String,
    pub endpoint_id: Option<String>,
}

const CONTACT_COLS: &str = "contact_id, display_name, public_key_pem, key_bits, fingerprint, verified, verified_at, imported_at, endpoint_id";

fn contact_row(r: &Row) -> rusqlite::Result<ContactRow> {
    Ok(ContactRow {
        contact_id: r.get(0)?,
        display_name: r.get(1)?,
        public_key_pem: r.get(2)?,
        key_bits: r.get(3)?,
        fingerprint: r.get(4)?,
        verified: r.get(5)?,
        verified_at: r.get(6)?,
        imported_at: r.get(7)?,
        endpoint_id: r.get(8)?,
    })
}

pub fn contact_insert(
    display_name: &str,
    public_key_pem: &str,
    key_bits: u32,
    fingerprint: &str,
) -> Result<ContactRow> {
    with(|c| {
        c.execute(
            "INSERT INTO contact (display_name, public_key_pem, key_bits, fingerprint, imported_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![display_name, public_key_pem, key_bits, fingerprint, now()],
        )?;
        let id = c.last_insert_rowid();
        c.query_row(
            &format!("SELECT {CONTACT_COLS} FROM contact WHERE contact_id = ?1"),
            [id],
            contact_row,
        )
    })
}

pub fn contact_list() -> Result<Vec<ContactRow>> {
    with(|c| {
        let mut st = c.prepare(&format!(
            "SELECT {CONTACT_COLS} FROM contact ORDER BY display_name"
        ))?;
        st.query_map([], contact_row)?.collect()
    })
}

pub fn contact_get(contact_id: i64) -> Result<Option<ContactRow>> {
    with(|c| {
        c.query_row(
            &format!("SELECT {CONTACT_COLS} FROM contact WHERE contact_id = ?1"),
            [contact_id],
            contact_row,
        )
        .optional()
    })
}

pub fn contact_by_fingerprint(fingerprint: &str) -> Result<Option<ContactRow>> {
    with(|c| {
        c.query_row(
            &format!("SELECT {CONTACT_COLS} FROM contact WHERE fingerprint = ?1"),
            [fingerprint],
            contact_row,
        )
        .optional()
    })
}

pub fn contact_mark_verified(contact_id: i64) -> Result<()> {
    with(|c| {
        c.execute(
            "UPDATE contact SET verified = 1, verified_at = ?2 WHERE contact_id = ?1",
            params![contact_id, now()],
        )
        .map(|_| ())
    })
}

pub fn contact_set_endpoint(contact_id: i64, endpoint_id: Option<&str>) -> Result<()> {
    with(|c| {
        c.execute(
            "UPDATE contact SET endpoint_id = ?2 WHERE contact_id = ?1",
            params![contact_id, endpoint_id],
        )
        .map(|_| ())
    })
}

/// تغيير اسم جهة اتصال موجودة (UC-02 4b).
pub fn contact_rename(contact_id: i64, name: &str) -> Result<()> {
    with(|c| {
        c.execute(
            "UPDATE contact SET display_name = ?2 WHERE contact_id = ?1",
            params![contact_id, name],
        )
        .map(|_| ())
    })
}

pub fn contact_delete(contact_id: i64) -> Result<()> {
    with(|c| {
        c.execute("DELETE FROM contact WHERE contact_id = ?1", [contact_id])
            .map(|_| ())
    })
}

// ---------- conversation ----------

#[derive(Debug, Clone)]
pub struct ConversationRow {
    pub conversation_id: i64,
    pub contact_id: i64,
    pub created_at: String,
    pub last_message_at: Option<String>,
}

/// محادثة واحدة لكل جهة اتصال.
pub fn conversation_get_or_create(contact_id: i64) -> Result<i64> {
    with(|c| {
        let found: Option<i64> = c
            .query_row(
                "SELECT conversation_id FROM conversation WHERE contact_id = ?1",
                [contact_id],
                |r| r.get(0),
            )
            .optional()?;
        if let Some(id) = found {
            return Ok(id);
        }
        c.execute(
            "INSERT INTO conversation (contact_id, created_at) VALUES (?1, ?2)",
            params![contact_id, now()],
        )?;
        Ok(c.last_insert_rowid())
    })
}

pub fn conversation_list() -> Result<Vec<ConversationRow>> {
    with(|c| {
        let mut st = c.prepare(
            "SELECT conversation_id, contact_id, created_at, last_message_at FROM conversation
             ORDER BY COALESCE(last_message_at, created_at) DESC",
        )?;
        st.query_map([], |r| {
            Ok(ConversationRow {
                conversation_id: r.get(0)?,
                contact_id: r.get(1)?,
                created_at: r.get(2)?,
                last_message_at: r.get(3)?,
            })
        })?
        .collect()
    })
}

pub fn conversation_find(contact_id: i64) -> Result<Option<i64>> {
    with(|c| {
        c.query_row(
            "SELECT conversation_id FROM conversation WHERE contact_id = ?1",
            [contact_id],
            |r| r.get(0),
        )
        .optional()
    })
}

pub fn conversation_delete(conversation_id: i64) -> Result<()> {
    with(|c| {
        c.execute(
            "DELETE FROM conversation WHERE conversation_id = ?1",
            [conversation_id],
        )
        .map(|_| ())
    })
}

// ---------- chat_message ----------

#[derive(Debug, Clone)]
pub struct MessageRow {
    pub message_id: String,
    pub conversation_id: i64,
    pub direction: String,
    pub sent_at: String,
    pub body_ciphertext: Vec<u8>,
    pub body_nonce: Vec<u8>,
    pub verification_status: String,
}

pub fn message_insert(m: &MessageRow) -> Result<()> {
    with(|c| {
        c.execute(
            "INSERT INTO chat_message (message_id, conversation_id, direction, sent_at, body_ciphertext, body_nonce, verification_status)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![m.message_id, m.conversation_id, m.direction, m.sent_at, m.body_ciphertext, m.body_nonce, m.verification_status],
        )?;
        c.execute(
            "UPDATE conversation SET last_message_at = ?2 WHERE conversation_id = ?1",
            params![m.conversation_id, m.sent_at],
        )
        .map(|_| ())
    })
}

pub fn message_list(conversation_id: i64) -> Result<Vec<MessageRow>> {
    with(|c| {
        let mut st = c.prepare(
            "SELECT message_id, conversation_id, direction, sent_at, body_ciphertext, body_nonce, verification_status
             FROM chat_message WHERE conversation_id = ?1 ORDER BY sent_at, rowid",
        )?;
        st.query_map([conversation_id], |r| {
            Ok(MessageRow {
                message_id: r.get(0)?,
                conversation_id: r.get(1)?,
                direction: r.get(2)?,
                sent_at: r.get(3)?,
                body_ciphertext: r.get(4)?,
                body_nonce: r.get(5)?,
                verification_status: r.get(6)?,
            })
        })?
        .collect()
    })
}

// ---------- audit_log (FR-30): الوقت والنوع والحالة وSHA-256 للملف فقط ----------

#[derive(Debug, Clone)]
pub struct AuditRow {
    pub event_id: i64,
    pub occurred_at: String,
    pub operation_type: String,
    pub status: String,
    pub file_sha256: Option<String>,
}

pub fn audit(op: &str, status: &str, file_sha256: Option<&str>) -> Result<()> {
    with(|c| {
        c.execute(
            "INSERT INTO audit_log (occurred_at, operation_type, status, file_sha256) VALUES (?1, ?2, ?3, ?4)",
            params![now(), op, status, file_sha256],
        )
        .map(|_| ())
    })
}

/// استعلام السجل مع فلتر اختياري بالنوع والفترة (FR-31)، الأحدث أولًا.
pub fn audit_query(
    op: Option<&str>,
    from: Option<&str>,
    to: Option<&str>,
) -> Result<Vec<AuditRow>> {
    with(|c| {
        let mut st = c.prepare(
            "SELECT event_id, occurred_at, operation_type, status, file_sha256 FROM audit_log
             WHERE (?1 IS NULL OR operation_type = ?1)
               AND (?2 IS NULL OR occurred_at >= ?2)
               AND (?3 IS NULL OR occurred_at <= ?3)
             ORDER BY event_id DESC",
        )?;
        st.query_map(params![op, from, to], |r| {
            Ok(AuditRow {
                event_id: r.get(0)?,
                occurred_at: r.get(1)?,
                operation_type: r.get(2)?,
                status: r.get(3)?,
                file_sha256: r.get(4)?,
            })
        })?
        .collect()
    })
}

// ---------- setting ----------

pub fn setting_get(name: &str) -> Result<Option<String>> {
    with(|c| {
        c.query_row("SELECT value FROM setting WHERE name = ?1", [name], |r| {
            r.get(0)
        })
        .optional()
    })
}

pub fn setting_set(name: &str, value: &str) -> Result<()> {
    with(|c| {
        c.execute(
            "INSERT INTO setting (name, value) VALUES (?1, ?2)
             ON CONFLICT(name) DO UPDATE SET value = excluded.value",
            params![name, value],
        )
        .map(|_| ())
    })
}

/// الاتصال عام لكل العملية، فالاختبارات التي تستخدمه تعمل بالتتابع.
#[cfg(test)]
pub(crate) fn test_db() -> MutexGuard<'static, ()> {
    static LOCK: Mutex<()> = Mutex::new(());
    let guard = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    open(":memory:").unwrap();
    guard
}

#[cfg(test)]
mod tests {
    use super::*;

    fn count(table: &str) -> i64 {
        with(|c| c.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0))).unwrap()
    }

    fn columns(table: &str) -> Vec<String> {
        with(|c| {
            let mut st = c.prepare(&format!("SELECT name FROM pragma_table_info('{table}')"))?;
            st.query_map([], |r| r.get(0))?.collect()
        })
        .unwrap()
    }

    /// FR-29: رسائل المحادثة بلا أي عمود نص صريح.
    #[test]
    fn chat_message_has_no_plaintext_column() {
        let _g = test_db();
        assert_eq!(
            columns("chat_message"),
            [
                "message_id",
                "conversation_id",
                "direction",
                "sent_at",
                "body_ciphertext",
                "body_nonce",
                "verification_status",
            ]
        );
    }

    /// FR-30: السجل يحفظ الوقت والنوع والحالة وSHA-256 فقط.
    #[test]
    fn audit_log_has_no_content_column() {
        let _g = test_db();
        assert_eq!(
            columns("audit_log"),
            [
                "event_id",
                "occurred_at",
                "operation_type",
                "status",
                "file_sha256",
            ]
        );
    }

    #[test]
    fn creates_all_tables() {
        let _g = test_db();
        for t in [
            "key_pair",
            "contact",
            "conversation",
            "chat_message",
            "audit_log",
            "setting",
        ] {
            assert_eq!(count(t), 0);
        }
    }

    #[test]
    fn first_key_is_primary_and_fingerprint_is_unique() {
        let _g = test_db();
        let a = key_insert("أ", 2048, "pub", "enc", "FP1").unwrap();
        assert!(a.is_primary);
        let b = key_insert("ب", 2048, "pub", "enc", "FP2").unwrap();
        assert!(!b.is_primary);
        assert!(key_insert("ج", 2048, "pub", "enc", "FP1").is_err());
        key_set_primary(b.key_id).unwrap();
        assert_eq!(key_primary().unwrap().unwrap().key_id, b.key_id);
        key_delete(b.key_id).unwrap();
        assert_eq!(key_primary().unwrap().unwrap().key_id, a.key_id);
    }

    #[test]
    fn rejects_bad_key_bits() {
        let _g = test_db();
        assert!(key_insert("أ", 1024, "pub", "enc", "FP").is_err());
    }

    /// الحالتان: بلا تأكيد لا يتغير شيء، وبعد التأكيد يتغير الاسم فقط (UC-02 4b).
    #[test]
    fn duplicate_fingerprint_keeps_row_and_rename_changes_only_name() {
        let _g = test_db();
        let first = contact_insert("أ", "pub", 2048, "FP").unwrap();
        contact_mark_verified(first.contact_id).unwrap();

        assert!(contact_insert("ب", "pub", 2048, "FP").is_err());
        let found = contact_by_fingerprint("FP").unwrap().unwrap();
        assert_eq!(found.display_name, "أ");

        contact_rename(found.contact_id, "ب").unwrap();
        let renamed = contact_by_fingerprint("FP").unwrap().unwrap();
        assert_eq!(renamed.contact_id, first.contact_id);
        assert_eq!(renamed.display_name, "ب");
        assert!(renamed.verified, "تغيير الاسم لا يمس حالة التوثيق");
        assert_eq!(count("contact"), 1);
    }

    #[test]
    fn contact_fingerprint_is_unique() {
        let _g = test_db();
        contact_insert("أ", "pub", 2048, "FP").unwrap();
        assert!(contact_insert("ب", "pub", 2048, "FP").is_err());
        assert_eq!(
            contact_by_fingerprint("FP").unwrap().unwrap().display_name,
            "أ"
        );
    }

    #[test]
    fn delete_contact_cascades() {
        let _g = test_db();
        let contact = contact_insert("أ", "pub", 2048, "FP").unwrap();
        let conv = conversation_get_or_create(contact.contact_id).unwrap();
        assert_eq!(
            conversation_get_or_create(contact.contact_id).unwrap(),
            conv
        );
        message_insert(&MessageRow {
            message_id: "m1".into(),
            conversation_id: conv,
            direction: "sent".into(),
            sent_at: now(),
            body_ciphertext: vec![1],
            body_nonce: vec![2],
            verification_status: "verified".into(),
        })
        .unwrap();
        assert_eq!(message_list(conv).unwrap().len(), 1);
        contact_delete(contact.contact_id).unwrap();
        assert_eq!(count("conversation"), 0);
        assert_eq!(count("chat_message"), 0);
    }

    #[test]
    fn audit_filters() {
        let _g = test_db();
        audit("UNLOCK", "success", None).unwrap();
        audit("MSG_ENCRYPT", "failure", Some("abc")).unwrap();
        assert_eq!(audit_query(None, None, None).unwrap().len(), 2);
        let rows = audit_query(Some("MSG_ENCRYPT"), None, None).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].file_sha256.as_deref(), Some("abc"));
        assert_eq!(audit_query(None, Some("2999"), None).unwrap().len(), 0);
    }

    #[test]
    fn settings_upsert() {
        let _g = test_db();
        assert_eq!(setting_get("x").unwrap(), None);
        setting_set("x", "1").unwrap();
        setting_set("x", "2").unwrap();
        assert_eq!(setting_get("x").unwrap().as_deref(), Some("2"));
    }
}
