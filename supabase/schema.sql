-- BRAHMO Governance Engine — PostgreSQL Schema
-- Compatible with Supabase and any PostgreSQL 14+ instance
-- Run this in: Supabase SQL Editor → New Query

-- ─────────────────────────────────────────────────────
-- TABLES
-- ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    config JSONB DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS hierarchy_levels (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organizations(id),
    level_number INTEGER NOT NULL,
    level_name TEXT NOT NULL,
    department TEXT
);

CREATE TABLE IF NOT EXISTS knowledge_nodes (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organizations(id),
    hierarchy_level_id TEXT REFERENCES hierarchy_levels(id),
    type TEXT NOT NULL CHECK (type IN ('CONSTRAINT', 'DECISION', 'ANTI_PATTERN', 'FACT')),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    importance DECIMAL(3,2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN (
        'ACTIVE', 'REVIEW_REQUIRED', 'SUPERSEDED', 'EXPIRED', 'LEGAL_HOLD'
    )),
    superseded_by TEXT REFERENCES knowledge_nodes(id),
    department TEXT,
    valid_until TIMESTAMPTZ,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS edges (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    source_id TEXT NOT NULL REFERENCES knowledge_nodes(id),
    target_id TEXT NOT NULL REFERENCES knowledge_nodes(id),
    edge_type TEXT NOT NULL CHECK (edge_type IN (
        'SUPPORTS', 'CONTRADICTS', 'SUPERSEDES', 'DERIVED_FROM', 'REQUIRES'
    )),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organizations(id),
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('ADMIN', 'HOD', 'EDITOR', 'VIEWER')),
    department TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    node_id TEXT REFERENCES knowledge_nodes(id),
    action TEXT NOT NULL CHECK (action IN (
        'CREATE', 'SUPERSEDE', 'STATUS_CHANGE', 'CASCADE_TRIGGER',
        'CASCADE_SKIP', 'LEGAL_HOLD', 'LEGAL_RELEASE', 'REVIEW_CONFIRMED'
    )),
    old_value TEXT,
    new_value TEXT,
    actor_id TEXT NOT NULL,
    org_id TEXT NOT NULL,
    reason TEXT,
    metadata JSONB DEFAULT '{}',
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pulse_alerts (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id),
    alert_type TEXT NOT NULL CHECK (alert_type IN (
        'CASCADE', 'HEALTH_DROP', 'STALE_NODE', 'REVIEW_COMPLETED'
    )),
    severity TEXT NOT NULL CHECK (severity IN ('URGENT', 'WARNING', 'INFO')),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    link TEXT,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS health_score_cache (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    org_id TEXT NOT NULL,
    department TEXT,
    coverage DECIMAL(5,4),
    freshness DECIMAL(5,4),
    balance DECIMAL(5,4),
    consistency DECIMAL(5,4),
    overall DECIMAL(5,4),
    is_pending BOOLEAN DEFAULT FALSE,
    computed_at TIMESTAMPTZ DEFAULT NOW(),

    FOREIGN KEY (org_id) REFERENCES organizations(id)
);

-- ─────────────────────────────────────────────────────
-- INDEXES (match assessment spec exactly)
-- ─────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_edges_target     ON edges(target_id);
CREATE INDEX IF NOT EXISTS idx_edges_source     ON edges(source_id);
CREATE INDEX IF NOT EXISTS idx_edges_type       ON edges(edge_type);
CREATE INDEX IF NOT EXISTS idx_nodes_status     ON knowledge_nodes(status);
CREATE INDEX IF NOT EXISTS idx_nodes_dept       ON knowledge_nodes(department);
CREATE INDEX IF NOT EXISTS idx_audit_node       ON audit_log(node_id);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp  ON audit_log(timestamp);
CREATE INDEX IF NOT EXISTS idx_alerts_user      ON pulse_alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_alerts_read      ON pulse_alerts(is_read);
CREATE INDEX IF NOT EXISTS idx_hscache_org      ON health_score_cache(org_id, computed_at DESC);
