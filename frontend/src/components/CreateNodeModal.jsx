/** CreateNodeModal — create a new knowledge node and optionally link it to another node */
import { useState } from 'react';
import { api } from '../api.js';

const NODE_TYPES = ['CONSTRAINT', 'DECISION', 'ANTI_PATTERN', 'FACT'];
const DEPARTMENTS = ['Medicine', 'Orthopaedics', 'Surgery', 'Critical Care', 'Compliance', 'Radiology', 'Administration'];
const EDGE_TYPES = [
  { value: 'DERIVED_FROM', label: '→ Derived From (child of parent)', hint: 'New node is derived from the linked node' },
  { value: 'SUPPORTS',     label: '→ Supports (supports linked node)', hint: 'New node provides supporting evidence' },
  { value: 'CONTRADICTS',  label: '→ Contradicts (conflicts with linked)', hint: 'New node contradicts the linked node' },
  { value: 'REQUIRES',     label: '→ Requires (depends on linked)', hint: 'New node requires the linked node' },
];

function formatType(t) {
  return t.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export function CreateNodeModal({ activeUser, nodes, onClose, onSuccess }) {
  const [step, setStep] = useState(1); // 1 = node details, 2 = link (optional)
  const [createdNode, setCreatedNode] = useState(null);

  // Step 1 fields
  const [title, setTitle]       = useState('');
  const [type, setType]         = useState('CONSTRAINT');
  const [department, setDept]   = useState(activeUser?.department || DEPARTMENTS[0]);
  const [content, setContent]   = useState('');
  const [importance, setImp]    = useState('1.0');
  const [busy, setBusy]         = useState(false);
  const [err, setErr]           = useState(null);

  // Step 2 fields (optional relationship)
  const [linkNodeId, setLinkNodeId]   = useState('');
  const [edgeType, setEdgeType]       = useState('DERIVED_FROM');
  const [direction, setDirection]     = useState('from'); // 'from' = newNode→linked, 'to' = linked→newNode
  const [linkBusy, setLinkBusy]       = useState(false);
  const [linkErr, setLinkErr]         = useState(null);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const node = await api.createNode({
        orgId:      'supra',
        type,
        title:      title.trim(),
        content:    content.trim(),
        department,
        importance: parseFloat(importance) || 1.0,
        actorId:    activeUser.id,
      });
      setCreatedNode(node);
      setStep(2);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddLink = async () => {
    if (!linkNodeId) { onSuccess(createdNode); return; }
    setLinkBusy(true);
    setLinkErr(null);
    try {
      await api.addEdge(createdNode.id, {
        targetNodeId: linkNodeId,
        edgeType,
        actorId: activeUser.id,
        direction,
      });
      onSuccess(createdNode);
    } catch (e) {
      setLinkErr(e.message);
    } finally {
      setLinkBusy(false);
    }
  };

  const linkableNodes = nodes.filter(n => n.id !== createdNode?.id && n.status !== 'SUPERSEDED' && n.status !== 'EXPIRED');

  const inputStyle = {
    width: '100%', padding: '9px 12px', borderRadius: 10,
    background: 'hsl(220 14% 12%)', border: '1px solid hsl(220 14% 24%)',
    color: 'hsl(220 15% 88%)', fontSize: 13, outline: 'none', boxSizing: 'border-box',
  };
  const selectStyle = { ...inputStyle, cursor: 'pointer' };
  const labelStyle  = { fontSize: 11, fontWeight: 600, color: 'hsl(220 15% 55%)', display: 'block', marginBottom: 6 };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'hsl(220 20% 4% / 0.88)',
      backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
    }} onClick={onClose}>
      <div
        className="glass-bright animate-fade-up"
        style={{ width: '100%', maxWidth: 540, padding: 28 }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'hsl(220 15% 90%)' }}>
              {step === 1 ? '✦ Create Knowledge Node' : '🔗 Link to Existing Node'}
            </div>
            <div style={{ fontSize: 12, color: 'hsl(220 15% 45%)', marginTop: 2 }}>
              {step === 1
                ? 'ADMIN · HOD · EDITOR access required'
                : `Created: "${createdNode?.title}" — optionally add a relationship`}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'hsl(220 15% 50%)', fontSize: 18 }}>✕</button>
        </div>

        {/* Step indicator */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          {[1, 2].map(s => (
            <div key={s} style={{
              height: 3, flex: 1, borderRadius: 2,
              background: s <= step ? 'hsl(185 65% 50%)' : 'hsl(220 14% 18%)',
              transition: 'background 0.3s',
            }} />
          ))}
        </div>

        {/* ── STEP 1: Node Details ── */}
        {step === 1 && (
          <form onSubmit={handleCreate}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label style={labelStyle}>TYPE</label>
                <select value={type} onChange={e => setType(e.target.value)} style={selectStyle}>
                  {NODE_TYPES.map(t => <option key={t} value={t}>{formatType(t)}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>DEPARTMENT</label>
                <select value={department} onChange={e => setDept(e.target.value)} style={selectStyle}>
                  {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={labelStyle}>TITLE <span style={{ color: 'hsl(0 70% 55%)' }}>*</span></label>
              <input
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. High-Alert Medication Protocol v2"
                required
                style={inputStyle}
              />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={labelStyle}>CONTENT <span style={{ color: 'hsl(220 15% 35%)' }}>(optional)</span></label>
              <textarea
                value={content}
                onChange={e => setContent(e.target.value)}
                rows={3}
                placeholder="Clinical details, guidelines, or rationale…"
                style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }}
              />
            </div>

            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>IMPORTANCE <span style={{ color: 'hsl(220 15% 35%)' }}>0.0 – 2.0</span></label>
              <input
                type="number" min="0" max="2" step="0.1"
                value={importance}
                onChange={e => setImp(e.target.value)}
                style={{ ...inputStyle, width: 120 }}
              />
            </div>

            {err && (
              <div style={{
                background: 'hsl(0 70% 48% / 0.15)', border: '1px solid hsl(0 70% 48% / 0.4)',
                borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 12, color: 'hsl(0 70% 65%)',
              }}>⚠ {err}</div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy || !title.trim()}>
                {busy ? '⟳ Creating…' : '✦ Create Node →'}
              </button>
            </div>
          </form>
        )}

        {/* ── STEP 2: Link to Existing Node ── */}
        {step === 2 && (
          <div>
            {/* Success banner */}
            <div style={{
              background: 'hsl(145 65% 45% / 0.1)', border: '1px solid hsl(145 65% 45% / 0.35)',
              borderRadius: 10, padding: '10px 14px', marginBottom: 16,
            }}>
              <div style={{ fontSize: 10, color: 'hsl(145 65% 60%)', fontWeight: 600, marginBottom: 2 }}>✓ NODE CREATED</div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{createdNode?.title}</div>
              <div style={{ fontSize: 10, color: 'hsl(220 15% 40%)', fontFamily: 'var(--font-mono)', marginTop: 2 }}>
                {createdNode?.id} · {createdNode?.department}
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={labelStyle}>LINK TO EXISTING NODE <span style={{ color: 'hsl(220 15% 35%)' }}>(optional — skip to finish)</span></label>
              <select value={linkNodeId} onChange={e => setLinkNodeId(e.target.value)} style={selectStyle}>
                <option value="">— No link, finish now —</option>
                {linkableNodes.map(n => (
                  <option key={n.id} value={n.id}>{n.title} ({n.id})</option>
                ))}
              </select>
            </div>

            {linkNodeId && (
              <>
                <div style={{ marginBottom: 14 }}>
                  <label style={labelStyle}>RELATIONSHIP TYPE</label>
                  <select value={edgeType} onChange={e => setEdgeType(e.target.value)} style={selectStyle}>
                    {EDGE_TYPES.map(et => <option key={et.value} value={et.value}>{et.label}</option>)}
                  </select>
                  <div style={{ fontSize: 11, color: 'hsl(220 15% 38%)', marginTop: 4 }}>
                    {EDGE_TYPES.find(et => et.value === edgeType)?.hint}
                  </div>
                </div>

                <div style={{ marginBottom: 20 }}>
                  <label style={labelStyle}>DIRECTION</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {[
                      { val: 'from', label: `New node → linked node (new is child/source)` },
                      { val: 'to',   label: `Linked node → new node (new is parent/target)` },
                    ].map(opt => (
                      <label key={opt.val} style={{
                        flex: 1, padding: '8px 10px', borderRadius: 8, cursor: 'pointer',
                        border: `1px solid ${direction === opt.val ? 'hsl(185 65% 50% / 0.6)' : 'hsl(220 14% 22%)'}`,
                        background: direction === opt.val ? 'hsl(185 65% 35% / 0.15)' : 'hsl(220 14% 10%)',
                        fontSize: 11, color: direction === opt.val ? 'hsl(185 65% 70%)' : 'hsl(220 15% 50%)',
                        display: 'flex', alignItems: 'center', gap: 6,
                        transition: 'all 0.15s ease',
                      }}>
                        <input type="radio" name="direction" value={opt.val}
                          checked={direction === opt.val} onChange={() => setDirection(opt.val)}
                          style={{ accentColor: 'hsl(185 65% 50%)' }}
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}

            {linkErr && (
              <div style={{
                background: 'hsl(0 70% 48% / 0.15)', border: '1px solid hsl(0 70% 48% / 0.4)',
                borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 12, color: 'hsl(0 70% 65%)',
              }}>⚠ {linkErr}</div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-ghost" onClick={() => onSuccess(createdNode)}>
                Skip — Finish
              </button>
              <button type="button" className="btn btn-primary" onClick={handleAddLink} disabled={linkBusy}>
                {linkBusy ? '⟳ Linking…' : linkNodeId ? '🔗 Link & Finish' : '✓ Finish'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
