import type { RequestedPriority, TicketStatus } from "@prisma/client";
import { getPrisma } from "../src/prisma.js";
import { hashPassword } from "../src/services/password.js";

async function main() {
  const prisma = getPrisma();

  const categories = ["Account and Access", "Hardware", "Software", "Network"];
  const categoryMap = new Map<string, number>();
  for (const name of categories) {
    const cat = await prisma.category.upsert({ where: { name }, update: {}, create: { name } });
    categoryMap.set(name, cat.id);
  }

  const relatedSystems = [
    "Email", "Campus Wi-Fi", "VPN", "LEB2 App",
    "Grade Submission App", "Printer", "Corporate Laptop",
  ];
  const systemMap = new Map<string, number>();
  for (const name of relatedSystems) {
    const sys = await prisma.relatedSystem.upsert({
      where: { name },
      update: {},
      create: { name, isActive: true },
    });
    systemMap.set(name, sys.id);
  }

  // Requesters: 4 active + 1 inactive (David Lee intentionally has 0 seeded tickets)
  const requesterPasswordHash = await hashPassword("Requester123!");
  const activeRequesters = [
    { name: "Jennifer Anderson", email: "jennifer.anderson@example.com" },
    { name: "Michael Brown", email: "michael.brown@example.com" },
    { name: "Sarah Johnson", email: "sarah.johnson@example.com" },
    { name: "David Lee", email: "david.lee@example.com" },
  ];
  const userMap = new Map<string, number>();
  for (const r of activeRequesters) {
    const u = await prisma.user.upsert({
      where: { email: r.email },
      update: {},
      create: {
        ...r,
        role: "REQUESTER",
        isActive: true,
        passwordHash: requesterPasswordHash,
        mustChangePassword: false,
      },
    });
    userMap.set(r.email, u.id);
  }
  const formerEmployee = await prisma.user.upsert({
    where: { email: "former.employee@example.com" },
    update: {},
    create: {
      name: "Former Employee",
      email: "former.employee@example.com",
      role: "REQUESTER",
      isActive: false,
      passwordHash: requesterPasswordHash,
      mustChangePassword: false,
    },
  });
  userMap.set(formerEmployee.email, formerEmployee.id);

  // IT Staff: 3 active + 1 inactive (Chris Nguyen intentionally owns 0 seeded tickets)
  const staffPasswordHash = await hashPassword("Staff123!");
  const activeStaff = [
    { name: "Alex Thompson", email: "alex.thompson@tiktockit.com" },
    { name: "Priya Patel", email: "priya.patel@tiktockit.com" },
    { name: "Chris Nguyen", email: "chris.nguyen@tiktockit.com" },
  ];
  for (const s of activeStaff) {
    const u = await prisma.user.upsert({
      where: { email: s.email },
      update: {},
      create: {
        ...s,
        role: "IT_STAFF",
        isActive: true,
        passwordHash: staffPasswordHash,
        mustChangePassword: false,
      },
    });
    userMap.set(s.email, u.id);
  }
  const inactiveStaff = await prisma.user.upsert({
    where: { email: "inactive.staff@tiktockit.com" },
    update: {},
    create: {
      name: "Inactive Staff",
      email: "inactive.staff@tiktockit.com",
      role: "IT_STAFF",
      isActive: false,
      passwordHash: staffPasswordHash,
      mustChangePassword: false,
    },
  });
  userMap.set(inactiveStaff.email, inactiveStaff.id);

  // Administrator: 1 active
  const adminPasswordHash = await hashPassword("Admin123!");
  const admin = await prisma.user.upsert({
    where: { email: "admin@tiktockit.com" },
    update: {},
    create: {
      name: "System Administrator",
      email: "admin@tiktockit.com",
      role: "ADMIN",
      isActive: true,
      passwordHash: adminPasswordHash,
      mustChangePassword: false,
    },
  });
  userMap.set(admin.email, admin.id);

  // Lab 4 idempotent seed dataset (TKT-2026-9xxxxx range avoids collisions with count+1 generator)
  const jenniferId = userMap.get("jennifer.anderson@example.com")!;
  const michaelId = userMap.get("michael.brown@example.com")!;
  const sarahId = userMap.get("sarah.johnson@example.com")!;
  const alexId = userMap.get("alex.thompson@tiktockit.com")!;
  const priyaId = userMap.get("priya.patel@tiktockit.com")!;
  const chrisId = userMap.get("chris.nguyen@tiktockit.com")!;
  const adminId = userMap.get("admin@tiktockit.com")!;

  interface SeedAction {
    key: string;
    performedById: number;
    actionAt: string;
    description: string;
    result: string;
    followUpRequired?: boolean;
    followUpNote?: string | null;
    attachmentNotes?: string | null;
  }

  interface SeedTicket {
    ticketNumber: string;
    requesterId: number;
    ticketOwnerId: number | null;
    category: string;
    system: string;
    summary: string;
    description: string;
    requestedPriority: RequestedPriority;
    itPriority: RequestedPriority | null;
    currentStatus: TicketStatus;
    problemAppearsResolved?: boolean;
    actions: SeedAction[];
  }

  const seededTickets: SeedTicket[] = [
    // 1. NEW, unassigned, HIGH
    {
      ticketNumber: "TKT-2026-900001",
      requesterId: jenniferId,
      ticketOwnerId: null,
      category: "Network",
      system: "VPN",
      summary: "VPN disconnects every 10 minutes from home office",
      description: "Corporate VPN drops repeatedly during remote calls.",
      requestedPriority: "HIGH",
      itPriority: "HIGH",
      currentStatus: "NEW",
      actions: [],
    },
    // 2. NEW, unassigned, LOW
    {
      ticketNumber: "TKT-2026-900002",
      requesterId: michaelId,
      ticketOwnerId: null,
      category: "Hardware",
      system: "Printer",
      summary: "3rd floor printer low on magenta toner",
      description: "Color printouts have faint pink streaks.",
      requestedPriority: "LOW",
      itPriority: "LOW",
      currentStatus: "NEW",
      actions: [],
    },
    // 3. OPEN, unassigned, legacy null itPriority (requested HIGH -> effective HIGH)
    {
      ticketNumber: "TKT-2026-900003",
      requesterId: sarahId,
      ticketOwnerId: null,
      category: "Network",
      system: "Campus Wi-Fi",
      summary: "No Wi-Fi signal in seminar room B204",
      description: "Access point appears offline for all students in room B204.",
      requestedPriority: "HIGH",
      itPriority: null,
      currentStatus: "OPEN",
      actions: [],
    },
    // 4. OPEN, owned by Alex, MEDIUM, 1 action
    {
      ticketNumber: "TKT-2026-900004",
      requesterId: jenniferId,
      ticketOwnerId: alexId,
      category: "Account and Access",
      system: "Email",
      summary: "Shared mailbox permissions missing for Finance team",
      description: "Cannot send on behalf of finance@kmutt.ac.th after account migration.",
      requestedPriority: "MEDIUM",
      itPriority: "MEDIUM",
      currentStatus: "OPEN",
      actions: [
        {
          key: "seed-900004-1",
          performedById: alexId,
          actionAt: "2026-12-01T03:00:00.000Z",
          description: "Verified Exchange mailbox delegation group membership.",
          result: "Confirmed user is missing Send-As permission; preparing AD update.",
        },
      ],
    },
    // 5. OPEN, owned by Priya, LOW, 0 actions
    {
      ticketNumber: "TKT-2026-900005",
      requesterId: michaelId,
      ticketOwnerId: priyaId,
      category: "Software",
      system: "LEB2 App",
      summary: "Export gradebook CSV shows garbled Thai characters",
      description: "Opening the downloaded CSV in Excel breaks UTF-8 encoding.",
      requestedPriority: "LOW",
      itPriority: "LOW",
      currentStatus: "OPEN",
      actions: [],
    },
    // 6. IN_PROGRESS, owned by Alex, HIGH, 3+ actions (multiple performers, follow-up, attachment notes)
    {
      ticketNumber: "TKT-2026-900006",
      requesterId: jenniferId,
      ticketOwnerId: alexId,
      category: "Hardware",
      system: "Corporate Laptop",
      summary: "Laptop docking station drops external display and ethernet",
      description: "USB-C dock disconnects whenever power adapter is bumped.",
      requestedPriority: "HIGH",
      itPriority: "HIGH",
      currentStatus: "IN_PROGRESS",
      actions: [
        {
          key: "seed-900006-1",
          performedById: alexId,
          actionAt: "2026-12-02T02:15:00.000Z",
          description: "Inspected USB-C port and updated Thunderbolt firmware.",
          result: "Display stabilized briefly but ethernet still intermittent.",
          attachmentNotes: "See 'dock-diagnostics.png' attached to this ticket.",
        },
        {
          key: "seed-900006-2",
          performedById: priyaId,
          actionAt: "2026-12-03T04:30:00.000Z",
          description: "Swapped USB-C cable and tested with spare 100W dock at desk 4B.",
          result: "Link restored at 940 Mbps with zero drops during 30-minute soak test.",
        },
        {
          key: "seed-900006-3",
          performedById: chrisId,
          actionAt: "2026-12-04T06:00:00.000Z",
          description: "Ordered replacement power brick and logged asset tag swap.",
          result: "Temporary loaner dock assigned while replacement arrives.",
          followUpRequired: true,
          followUpNote: "Confirm permanent dock delivery on Monday morning.",
        },
      ],
    },
    // 7. IN_PROGRESS, owned by Alex, MEDIUM, 0 actions (Resolution-gate demo: NO_ACTIONS_TAKEN)
    {
      ticketNumber: "TKT-2026-900007",
      requesterId: michaelId,
      ticketOwnerId: alexId,
      category: "Software",
      system: "Grade Submission App",
      summary: "Grade submission form freezes on step 3",
      description: "Clicking Save Draft hangs with a spinning loader.",
      requestedPriority: "MEDIUM",
      itPriority: "MEDIUM",
      currentStatus: "IN_PROGRESS",
      actions: [],
    },
    // 8. IN_PROGRESS, UNASSIGNED, HIGH, 1 action (Resolution-gate demo: NO_ACTIVE_OWNER)
    {
      ticketNumber: "TKT-2026-900008",
      requesterId: sarahId,
      ticketOwnerId: null,
      category: "Network",
      system: "VPN",
      summary: "MFA prompt loops on mobile VPN client",
      description: "Approving the authenticator prompt redirects back to login.",
      requestedPriority: "HIGH",
      itPriority: "HIGH",
      currentStatus: "IN_PROGRESS",
      actions: [
        {
          key: "seed-900008-1",
          performedById: priyaId,
          actionAt: "2026-12-04T08:10:00.000Z",
          description: "Cleared stale OAuth refresh token on identity provider.",
          result: "User able to reach second factor screen; awaiting owner to verify completion.",
        },
      ],
    },
    // 9. IN_PROGRESS, owned by Priya, MEDIUM, 1 action
    {
      ticketNumber: "TKT-2026-900009",
      requesterId: jenniferId,
      ticketOwnerId: priyaId,
      category: "Account and Access",
      system: "LEB2 App",
      summary: "Teaching assistant missing course editor access",
      description: "New TA cannot upload lab handouts for CPE 334.",
      requestedPriority: "MEDIUM",
      itPriority: "MEDIUM",
      currentStatus: "IN_PROGRESS",
      actions: [
        {
          key: "seed-900009-1",
          performedById: priyaId,
          actionAt: "2026-12-05T02:00:00.000Z",
          description: "Granted TA editor role in course roster sync.",
          result: "Waiting for next hourly roster sync to confirm visibility.",
          followUpRequired: true,
          followUpNote: "Verify TA can upload a test handout after 10:00 sync.",
        },
      ],
    },
    // 10. WAITING_FOR_REQUESTER, owned by Alex, MEDIUM, 1 action
    {
      ticketNumber: "TKT-2026-900010",
      requesterId: jenniferId,
      ticketOwnerId: alexId,
      category: "Software",
      system: "Email",
      summary: "Calendar invites from external partners arrive in wrong time zone",
      description: "Events scheduled in UTC+7 show up 7 hours shifted on mobile.",
      requestedPriority: "MEDIUM",
      itPriority: "MEDIUM",
      currentStatus: "WAITING_FOR_REQUESTER",
      actions: [
        {
          key: "seed-900010-1",
          performedById: alexId,
          actionAt: "2026-12-05T04:20:00.000Z",
          description: "Checked mailbox regional settings and sent test invite.",
          result: "Mailbox timezone is Asia/Bangkok; asked requester to confirm mobile app version.",
        },
      ],
    },
    // 11. WAITING_FOR_REQUESTER, owned by Priya, LOW, 1 action
    {
      ticketNumber: "TKT-2026-900011",
      requesterId: michaelId,
      ticketOwnerId: priyaId,
      category: "Hardware",
      system: "Corporate Laptop",
      summary: "Request for second laptop charger for lab bench",
      description: "Need spare 65W USB-C charger for teaching lab.",
      requestedPriority: "LOW",
      itPriority: "LOW",
      currentStatus: "WAITING_FOR_REQUESTER",
      actions: [
        {
          key: "seed-900011-1",
          performedById: priyaId,
          actionAt: "2026-12-05T05:15:00.000Z",
          description: "Checked spare stock in IT storeroom.",
          result: "One 65W charger reserved; waiting for requester pickup confirmation.",
        },
      ],
    },
    // 12. RESOLVED, owned by Alex, HIGH, 1 action, problemAppearsResolved=true
    {
      ticketNumber: "TKT-2026-900012",
      requesterId: jenniferId,
      ticketOwnerId: alexId,
      category: "Network",
      system: "Campus Wi-Fi",
      summary: "Faculty lounge eduroam certificate warning",
      description: "Devices prompt untrusted certificate when joining eduroam.",
      requestedPriority: "HIGH",
      itPriority: "HIGH",
      currentStatus: "RESOLVED",
      problemAppearsResolved: true,
      actions: [
        {
          key: "seed-900012-1",
          performedById: alexId,
          actionAt: "2026-12-03T09:00:00.000Z",
          description: "Renewed RADIUS TLS certificate chain on authentication server.",
          result: "Verified clean handshake on Windows, macOS, and iOS clients.",
        },
      ],
    },
    // 13. RESOLVED, owned by Priya, LOW, 0 actions (legacy resolved ticket for WF-07)
    {
      ticketNumber: "TKT-2026-900013",
      requesterId: sarahId,
      ticketOwnerId: priyaId,
      category: "Account and Access",
      system: "Email",
      summary: "Update display name spelling in directory",
      description: "Middle initial missing from global address list.",
      requestedPriority: "LOW",
      itPriority: "LOW",
      currentStatus: "RESOLVED",
      actions: [],
    },
    // 14. CLOSED, owned by Alex, MEDIUM, 1 action
    {
      ticketNumber: "TKT-2026-900014",
      requesterId: jenniferId,
      ticketOwnerId: alexId,
      category: "Hardware",
      system: "Printer",
      summary: "Paper jam sensor stuck on hallway multifunction printer",
      description: "Printer reports jam in tray 2 even when empty.",
      requestedPriority: "MEDIUM",
      itPriority: "MEDIUM",
      currentStatus: "CLOSED",
      actions: [
        {
          key: "seed-900014-1",
          performedById: alexId,
          actionAt: "2026-12-01T07:45:00.000Z",
          description: "Cleaned optical paper sensor and cleared torn corner behind roller.",
          result: "Printed 20-page duplex test job with no errors.",
          attachmentNotes: "See 'printer-test-page.jpg' in attachments.",
        },
      ],
    },
    // 15. CLOSED, owned by Priya, LOW, 1 action
    {
      ticketNumber: "TKT-2026-900015",
      requesterId: michaelId,
      ticketOwnerId: priyaId,
      category: "Software",
      system: "Grade Submission App",
      summary: "PDF receipt download blocked by browser popup settings",
      description: "Could not download confirmation receipt after submitting grades.",
      requestedPriority: "LOW",
      itPriority: "LOW",
      currentStatus: "CLOSED",
      actions: [
        {
          key: "seed-900015-1",
          performedById: adminId,
          actionAt: "2026-12-02T06:30:00.000Z",
          description: "Allowed campus domain popups and verified PDF download.",
          result: "Requester downloaded receipt successfully.",
        },
      ],
    },
    // 16. REOPENED, owned by Alex, HIGH, 1 action
    {
      ticketNumber: "TKT-2026-900016",
      requesterId: sarahId,
      ticketOwnerId: alexId,
      category: "Hardware",
      system: "Corporate Laptop",
      summary: "Laptop fan rattling noise returned after repair",
      description: "Clicking sound from cooling fan resumed under heavy load.",
      requestedPriority: "HIGH",
      itPriority: "HIGH",
      currentStatus: "REOPENED",
      actions: [
        {
          key: "seed-900016-1",
          performedById: alexId,
          actionAt: "2026-12-04T03:00:00.000Z",
          description: "Cleaned dust from fan housing during initial visit.",
          result: "Noise stopped temporarily; bearing replacement now required.",
          followUpRequired: true,
          followUpNote: "Schedule fan assembly replacement with vendor.",
        },
      ],
    },
    // 17. REOPENED, owned by Priya, MEDIUM, 0 actions
    {
      ticketNumber: "TKT-2026-900017",
      requesterId: michaelId,
      ticketOwnerId: priyaId,
      category: "Account and Access",
      system: "VPN",
      summary: "Split-tunnel routing still blocks internal Git server",
      description: "Reopened because internal repo still times out over VPN.",
      requestedPriority: "MEDIUM",
      itPriority: "MEDIUM",
      currentStatus: "REOPENED",
      actions: [],
    },
    // 18. CANCELLED, unassigned, LOW, 0 actions
    {
      ticketNumber: "TKT-2026-900018",
      requesterId: sarahId,
      ticketOwnerId: null,
      category: "Software",
      system: "LEB2 App",
      summary: "Duplicate request for course archive access",
      description: "Created by mistake; already handled under another ticket.",
      requestedPriority: "LOW",
      itPriority: "LOW",
      currentStatus: "CANCELLED",
      actions: [],
    },
  ];

  for (const t of seededTickets) {
    const ticket = await prisma.ticket.upsert({
      where: { ticketNumber: t.ticketNumber },
      update: {},
      create: {
        ticketNumber: t.ticketNumber,
        requesterId: t.requesterId,
        ticketOwnerId: t.ticketOwnerId,
        categoryId: categoryMap.get(t.category)!,
        relatedSystemId: systemMap.get(t.system)!,
        summary: t.summary,
        description: t.description,
        requestedPriority: t.requestedPriority,
        itPriority: t.itPriority,
        currentStatus: t.currentStatus,
        problemAppearsResolved: t.problemAppearsResolved ?? false,
      },
    });

    for (const a of t.actions) {
      await prisma.actionTaken.upsert({
        where: {
          ticketId_clientRequestId: {
            ticketId: ticket.id,
            clientRequestId: a.key,
          },
        },
        update: {},
        create: {
          ticketId: ticket.id,
          performedById: a.performedById,
          actionAt: new Date(a.actionAt),
          description: a.description,
          result: a.result,
          followUpRequired: a.followUpRequired ?? false,
          followUpNote: a.followUpRequired ? (a.followUpNote ?? null) : null,
          attachmentNotes: a.attachmentNotes ?? null,
          clientRequestId: a.key,
        },
      });
    }
  }

  console.log("Seed complete. Local dev credentials (DO NOT use in production):");
  console.log("  Requester: jennifer.anderson@example.com / Requester123!");
  console.log("  Requester (0 tickets): david.lee@example.com / Requester123!");
  console.log("  IT Staff:  alex.thompson@tiktockit.com / Staff123!");
  console.log("  IT Staff (0 owned): chris.nguyen@tiktockit.com / Staff123!");
  console.log("  Admin:     admin@tiktockit.com / Admin123!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await getPrisma().$disconnect();
  });
