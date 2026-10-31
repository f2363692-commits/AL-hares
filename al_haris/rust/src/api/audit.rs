//! الجسر: السجل والإحصاءات (UC-10, FR-31).

use haris_core::store::{self, AuditRow};

pub struct AuditEntry {
    pub event_id: i64,
    pub occurred_at: String,
    pub operation_type: String,
    pub status: String,
    pub file_sha256: Option<String>,
}

impl From<AuditRow> for AuditEntry {
    fn from(r: AuditRow) -> Self {
        AuditEntry {
            event_id: r.event_id,
            occurred_at: r.occurred_at,
            operation_type: r.operation_type,
            status: r.status,
            file_sha256: r.file_sha256,
        }
    }
}

fn query(
    op: Option<String>,
    from: Option<String>,
    to: Option<String>,
) -> haris_core::error::Result<Vec<AuditRow>> {
    store::audit_query(op.as_deref(), from.as_deref(), to.as_deref())
}

/// السجل مع فلتر بالنوع والتاريخ، الأحدث أولًا.
pub fn audit_list(
    op: Option<String>,
    from: Option<String>,
    to: Option<String>,
) -> anyhow::Result<Vec<AuditEntry>> {
    Ok(query(op, from, to)?
        .into_iter()
        .map(AuditEntry::from)
        .collect())
}

/// تصدير CSV: الحقول قيم ثابتة من النظام فلا تحتاج اقتباسًا.
pub fn audit_csv(
    op: Option<String>,
    from: Option<String>,
    to: Option<String>,
) -> anyhow::Result<String> {
    let mut out = String::from("occurred_at,operation_type,status,file_sha256\n");
    for row in query(op, from, to)? {
        out.push_str(&format!(
            "{},{},{},{}\n",
            row.occurred_at,
            row.operation_type,
            row.status,
            row.file_sha256.unwrap_or_default()
        ));
    }
    Ok(out)
}

pub struct HomeStats {
    pub key_count: u32,
    pub operation_count: u32,
    pub recent: Vec<AuditEntry>,
}

/// عدّادا الرئيسية وآخر 5 عمليات (Fig. 3-7).
pub fn home_stats() -> anyhow::Result<HomeStats> {
    let rows = store::audit_query(None, None, None)?;
    Ok(HomeStats {
        key_count: store::key_list()?.len() as u32,
        operation_count: rows.len() as u32,
        recent: rows.into_iter().take(5).map(AuditEntry::from).collect(),
    })
}
