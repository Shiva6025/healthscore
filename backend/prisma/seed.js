const { PrismaClient } = require('@prisma/client');

// Seed script — loads 20 nodes, 5 users, 14 edges into PostgreSQL
const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding BRAHMO Governance database...');

  // ── Organization ──────────────────────────────────────────
  await prisma.organization.upsert({
    where: { id: 'supra' },
    update: {},
    create: {
      id: 'supra',
      name: 'Supra Multi-Specialty Hospital',
      config: {
        cascade_max_depth: 3,
        health_score_weights: {
          coverage: 0.25,
          freshness: 0.30,
          balance: 0.20,
          consistency: 0.25
        }
      }
    }
  });

  // ── Hierarchy Levels ──────────────────────────────────────
  const levels = [
    { id: 'HL-01',       orgId: 'supra', levelNumber: 1,  levelName: 'Hospital',           department: null },
    { id: 'HL-03',       orgId: 'supra', levelNumber: 3,  levelName: 'Clinical Division',   department: null },
    { id: 'HL-05-MED',   orgId: 'supra', levelNumber: 5,  levelName: 'Gen Medicine Dept',   department: 'medicine' },
    { id: 'HL-05-ORTHO', orgId: 'supra', levelNumber: 5,  levelName: 'Orthopaedics Dept',   department: 'ortho' },
    { id: 'HL-08-MED',   orgId: 'supra', levelNumber: 8,  levelName: 'Medicine General',    department: 'medicine' },
    { id: 'HL-08-ORTHO', orgId: 'supra', levelNumber: 8,  levelName: 'Ortho General',       department: 'ortho' },
    { id: 'HL-10-MED',   orgId: 'supra', levelNumber: 10, levelName: 'Medicine Ward',       department: 'medicine' },
    { id: 'HL-10-ORTHO', orgId: 'supra', levelNumber: 10, levelName: 'Ortho Ward',          department: 'ortho' },
  ];
  for (const level of levels) {
    await prisma.hierarchyLevel.upsert({ where: { id: level.id }, update: {}, create: level });
  }

  // ── Users ─────────────────────────────────────────────────
  const users = [
    { id: 'U-MEERA',  orgId: 'supra', name: 'Dr. Meera (HOD Medicine)', role: 'HOD',    department: 'medicine' },
    { id: 'U-ANANYA', orgId: 'supra', name: 'Dr. Ananya (Junior)',       role: 'EDITOR', department: 'medicine' },
    { id: 'U-VIKRAM', orgId: 'supra', name: 'Dr. Vikram (HOD Ortho)',    role: 'HOD',    department: 'ortho'    },
    { id: 'U-PRIYA',  orgId: 'supra', name: 'Nurse Priya',               role: 'VIEWER', department: 'ortho'    },
    { id: 'U-SURESH', orgId: 'supra', name: 'Admin Suresh',              role: 'ADMIN',  department: 'admin'    },
  ];
  for (const user of users) {
    await prisma.user.upsert({ where: { id: user.id }, update: {}, create: user });
  }

  // ── Knowledge Nodes ───────────────────────────────────────
  const nodes = [
    // ROOT — will be SUPERSEDED during demo
    {
      id: 'N-M08', orgId: 'supra', hierarchyLevelId: 'HL-05-MED', type: 'DECISION',
      title: 'Sepsis Protocol v2 (2024)',
      content: 'Supra Sepsis Bundle v2 (2024): blood cultures before antibiotics, lactate within 3 HOURS, 30mL/kg crystalloid for hypotension.',
      importance: 0.95, status: 'ACTIVE', department: 'medicine', createdBy: 'U-MEERA',
      createdAt: new Date('2024-03-01T10:00:00+05:30')
    },
    // DEPTH-1 children (6 direct DERIVED_FROM of Sepsis v2)
    {
      id: 'N-DRV-01', orgId: 'supra', hierarchyLevelId: 'HL-08-MED', type: 'DECISION',
      title: 'Lactate Monitoring Schedule',
      content: 'Lactate levels monitored per Sepsis v2 protocol: every 3 hours for suspected sepsis patients. ICU escalation if lactate > 4 mmol/L.',
      importance: 0.78, status: 'ACTIVE', department: 'medicine', createdBy: 'U-ANANYA',
      createdAt: new Date('2024-05-10T11:00:00+05:30')
    },
    {
      id: 'N-DRV-02', orgId: 'supra', hierarchyLevelId: 'HL-08-MED', type: 'DECISION',
      title: 'Night Shift Sepsis Screening',
      content: 'Night shift nurses screen for sepsis using qSOFA (based on Sepsis v2 parameters): altered mentation, RR >= 22, SBP <= 100.',
      importance: 0.75, status: 'ACTIVE', department: 'medicine', createdBy: 'U-MEERA',
      createdAt: new Date('2024-06-20T08:00:00+05:30')
    },
    {
      id: 'N-DRV-03', orgId: 'supra', hierarchyLevelId: 'HL-08-MED', type: 'DECISION',
      title: 'Empiric Antibiotic Selection',
      content: 'Based on Sepsis v2 bundle: Piperacillin-Tazobactam 4.5g IV within 3-hour window. Culture-guided de-escalation at 72 hours.',
      importance: 0.82, status: 'ACTIVE', department: 'medicine', createdBy: 'U-MEERA',
      createdAt: new Date('2024-07-05T15:00:00+05:30')
    },
    {
      id: 'N-DRV-04', orgId: 'supra', hierarchyLevelId: 'HL-05-MED', type: 'DECISION',
      title: 'ICU Admission from Sepsis Screening',
      content: 'Patients meeting 2/3 qSOFA criteria with lactate > 2 mmol/L: assess for ICU admission within 1 hour.',
      importance: 0.80, status: 'ACTIVE', department: 'medicine', createdBy: 'U-ANANYA',
      createdAt: new Date('2024-08-12T10:00:00+05:30')
    },
    {
      id: 'N-DRV-05', orgId: 'supra', hierarchyLevelId: 'HL-05-MED', type: 'FACT',
      title: 'Sepsis Mortality Tracking',
      content: 'Supra sepsis mortality Q3 2024: 18% (national average 22%). Improvement attributed to v2 bundle compliance reaching 78%.',
      importance: 0.60, status: 'ACTIVE', department: 'medicine', createdBy: 'U-MEERA',
      createdAt: new Date('2024-10-01T09:00:00+05:30')
    },
    {
      id: 'N-DRV-06', orgId: 'supra', hierarchyLevelId: 'HL-10-MED', type: 'DECISION',
      title: 'Pharmacy Pre-Auth for IV Antibiotics',
      content: 'Per Sepsis v2 timing: pharmacy pre-authorizes Pip-Tazo for suspected sepsis. No approval delay within 3-hour window.',
      importance: 0.72, status: 'ACTIVE', department: 'medicine', createdBy: 'U-ANANYA',
      createdAt: new Date('2024-11-15T14:00:00+05:30')
    },
    // DEPTH-2 grandchildren
    {
      id: 'N-DRV-04-A', orgId: 'supra', hierarchyLevelId: 'HL-08-MED', type: 'DECISION',
      title: 'ICU Bed Reservation Protocol',
      content: 'Based on ICU admission criteria (N-DRV-04): reserve 2 ICU beds per shift for suspected sepsis admissions.',
      importance: 0.65, status: 'ACTIVE', department: 'medicine', createdBy: 'U-ANANYA',
      createdAt: new Date('2025-01-20T10:00:00+05:30')
    },
    {
      id: 'N-DRV-04-B', orgId: 'supra', hierarchyLevelId: 'HL-10-MED', type: 'FACT',
      title: 'ICU Occupancy from Sepsis Admissions',
      content: 'ICU sepsis admissions average 3 per week (2024). Peak: 7 in monsoon season (water-borne infections).',
      importance: 0.55, status: 'ACTIVE', department: 'medicine', createdBy: 'U-MEERA',
      createdAt: new Date('2025-02-15T09:00:00+05:30')
    },
    {
      id: 'N-DRV-02-A', orgId: 'supra', hierarchyLevelId: 'HL-10-MED', type: 'DECISION',
      title: 'Night Shift Escalation Timing',
      content: 'Night shift sepsis screening positive: call duty doctor within 15 minutes. If no response: escalate to HOD within 30 minutes.',
      importance: 0.70, status: 'ACTIVE', department: 'medicine', createdBy: 'U-ANANYA',
      createdAt: new Date('2025-03-01T08:00:00+05:30')
    },
    // LEGAL_HOLD (in cascade path — MUST be skipped)
    {
      id: 'N-HELD', orgId: 'supra', hierarchyLevelId: 'HL-08-MED', type: 'DECISION',
      title: 'Sepsis Bundle Compliance Audit Data',
      content: 'Compliance data under medico-legal review: v2 bundle adherence was 78% in Q3 2024. Two adverse outcomes under investigation.',
      importance: 0.75, status: 'LEGAL_HOLD', department: 'medicine', createdBy: 'U-MEERA',
      createdAt: new Date('2024-09-01T10:00:00+05:30')
    },
    // Unrelated Medicine nodes (NOT affected by Sepsis cascade)
    {
      id: 'N-M01', orgId: 'supra', hierarchyLevelId: 'HL-05-MED', type: 'CONSTRAINT',
      title: 'Diabetic Fasting Protocol',
      content: 'Fasting diabetic patients: adjust insulin timing not dose. Skip Glimepiride on fast days.',
      importance: 0.90, status: 'ACTIVE', department: 'medicine', createdBy: 'U-MEERA',
      createdAt: new Date('2025-06-01T09:00:00+05:30')
    },
    {
      id: 'N-M03', orgId: 'supra', hierarchyLevelId: 'HL-05-MED', type: 'ANTI_PATTERN',
      title: 'Insulin Sliding Scale Alone',
      content: 'Do NOT use sliding scale as sole glycemic management. Always include basal insulin.',
      importance: 0.87, status: 'ACTIVE', department: 'medicine', createdBy: 'U-ANANYA',
      createdAt: new Date('2025-07-15T14:00:00+05:30')
    },
    {
      id: 'N-M04', orgId: 'supra', hierarchyLevelId: 'HL-08-MED', type: 'FACT',
      title: 'Medicine Ward Bed Capacity',
      content: 'Gen Medicine ward has 60 beds. Average occupancy: 88%. Seasonal peaks in monsoon.',
      importance: 0.50, status: 'ACTIVE', department: 'medicine', createdBy: 'U-MEERA',
      createdAt: new Date('2025-08-01T09:00:00+05:30')
    },
    {
      id: 'N-M05', orgId: 'supra', hierarchyLevelId: 'HL-10-MED', type: 'CONSTRAINT',
      title: 'High-Alert Medication Protocol',
      content: 'High-alert medications require double-nurse verification before administration.',
      importance: 0.92, status: 'ACTIVE', department: 'medicine', createdBy: 'U-MEERA',
      createdAt: new Date('2025-09-01T10:00:00+05:30')
    },
    // ORTHO nodes (for surprise cascade test)
    {
      id: 'N-O01', orgId: 'supra', hierarchyLevelId: 'HL-05-ORTHO', type: 'CONSTRAINT',
      title: 'DVT Prophylaxis Protocol',
      content: 'ALL ortho surgical patients: Enoxaparin 40mg SC daily. TKR 14d, THR 28d.',
      importance: 0.93, status: 'ACTIVE', department: 'ortho', createdBy: 'U-VIKRAM',
      createdAt: new Date('2025-04-01T10:00:00+05:30')
    },
    {
      id: 'N-O02', orgId: 'supra', hierarchyLevelId: 'HL-08-ORTHO', type: 'DECISION',
      title: 'Paracetamol First-Line Post-TKR',
      content: 'Paracetamol 650mg QDS first-line. Tramadol if VAS > 6. No NSAIDs.',
      importance: 0.88, status: 'ACTIVE', department: 'ortho', createdBy: 'U-VIKRAM',
      createdAt: new Date('2025-01-20T11:00:00+05:30')
    },
    {
      id: 'N-O03', orgId: 'supra', hierarchyLevelId: 'HL-08-ORTHO', type: 'DECISION',
      title: 'PT Within 24 Hours Post-TKR',
      content: 'Physiotherapy must begin within 24 hours of TKR. Day 1: ankle pumps.',
      importance: 0.90, status: 'ACTIVE', department: 'ortho', createdBy: 'U-VIKRAM',
      createdAt: new Date('2025-03-10T08:00:00+05:30')
    },
    {
      id: 'N-O04', orgId: 'supra', hierarchyLevelId: 'HL-10-ORTHO', type: 'FACT',
      title: 'Ortho Ward Capacity',
      content: 'Ortho Ward: 45 beds. 85-90% occupancy. Overflow to Medicine in winter.',
      importance: 0.50, status: 'ACTIVE', department: 'ortho', createdBy: 'U-VIKRAM',
      createdAt: new Date('2025-05-01T09:00:00+05:30')
    },
    // EXPIRED node (for freshness dimension)
    {
      id: 'N-EXP', orgId: 'supra', hierarchyLevelId: 'HL-05-MED', type: 'FACT',
      title: 'Antibiotic Sensitivity Report Q2 2024',
      content: 'E. coli sensitivity to Pip-Tazo: 89%. K. pneumoniae: 72%. Based on 2024 Q2 data.',
      importance: 0.55, status: 'EXPIRED', department: 'medicine', createdBy: 'U-MEERA',
      validUntil: new Date('2025-01-01T00:00:00+05:30'),
      createdAt: new Date('2024-07-01T09:00:00+05:30')
    },
  ];

  for (const node of nodes) {
    await prisma.knowledgeNode.upsert({ where: { id: node.id }, update: {}, create: node });
  }

  // ── Edges (CASCADE TREE + SUPPORTS) ───────────────────────
  const edges = [
    // Depth-1: 6 direct children of Sepsis v2
    { id: 'E-01', sourceId: 'N-DRV-01',   targetId: 'N-M08',    edgeType: 'DERIVED_FROM' },
    { id: 'E-02', sourceId: 'N-DRV-02',   targetId: 'N-M08',    edgeType: 'DERIVED_FROM' },
    { id: 'E-03', sourceId: 'N-DRV-03',   targetId: 'N-M08',    edgeType: 'DERIVED_FROM' },
    { id: 'E-04', sourceId: 'N-DRV-04',   targetId: 'N-M08',    edgeType: 'DERIVED_FROM' },
    { id: 'E-05', sourceId: 'N-DRV-05',   targetId: 'N-M08',    edgeType: 'DERIVED_FROM' },
    { id: 'E-06', sourceId: 'N-DRV-06',   targetId: 'N-M08',    edgeType: 'DERIVED_FROM' },
    // Depth-2: grandchildren
    { id: 'E-07', sourceId: 'N-DRV-04-A', targetId: 'N-DRV-04', edgeType: 'DERIVED_FROM' },
    { id: 'E-08', sourceId: 'N-DRV-04-B', targetId: 'N-DRV-04', edgeType: 'DERIVED_FROM' },
    { id: 'E-09', sourceId: 'N-DRV-02-A', targetId: 'N-DRV-02', edgeType: 'DERIVED_FROM' },
    // LEGAL_HOLD node also DERIVED_FROM Sepsis v2
    { id: 'E-10', sourceId: 'N-HELD',     targetId: 'N-M08',    edgeType: 'DERIVED_FROM' },
    // SUPPORTS edges (must NOT trigger cascade)
    { id: 'E-11', sourceId: 'N-M01',      targetId: 'N-DRV-01', edgeType: 'SUPPORTS'     },
    { id: 'E-12', sourceId: 'N-O01',      targetId: 'N-O02',    edgeType: 'SUPPORTS'     },
    // Ortho cascade tree (for surprise test — supersede N-O01)
    { id: 'E-13', sourceId: 'N-O02',      targetId: 'N-O01',    edgeType: 'DERIVED_FROM' },
    { id: 'E-14', sourceId: 'N-O03',      targetId: 'N-O01',    edgeType: 'DERIVED_FROM' },
  ];

  for (const edge of edges) {
    await prisma.edge.upsert({ where: { id: edge.id }, update: {}, create: edge });
  }

  console.log('✅ Seed complete!');
  console.log(`   📊 ${nodes.length} knowledge nodes`);
  console.log(`   👥 ${users.length} users`);
  console.log(`   🔗 ${edges.length} edges`);
  console.log(`   🏥 Organization: Supra Multi-Specialty Hospital`);
}

main()
  .catch((e) => { console.error('❌ Seed failed:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
