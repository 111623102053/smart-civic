/* eslint-disable no-console */
import {
  ComplaintStatus,
  ImageKind,
  PrismaClient,
  Priority,
  Role,
  UserStatus,
  AssignmentStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

const prisma = new PrismaClient();
const API_BASE = (process.env.PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');
const now = Date.now();
const daysAgo = (days: number) => new Date(now - days * 24 * 60 * 60 * 1000);
const hoursAfter = (date: Date, hours: number) => new Date(date.getTime() + hours * 60 * 60 * 1000);

const imageThemes = [
  {
    file: 'road.svg',
    title: 'Road damage',
    from: '#374151',
    to: '#111827',
    accent: '#f59e0b',
    scene: `<rect x="40" y="160" width="320" height="80" rx="8" fill="#4b5563"/><ellipse cx="190" cy="200" rx="62" ry="24" fill="#1f2937"/><ellipse cx="190" cy="197" rx="44" ry="15" fill="#0b1220"/><path d="M60 250h280" stroke="#fbbf24" stroke-width="4" stroke-dasharray="24 18" opacity=".7"/>`,
  },
  {
    file: 'garbage.svg',
    title: 'Garbage collection',
    from: '#065f46',
    to: '#052e2b',
    accent: '#fbbf24',
    scene: `<rect x="70" y="180" width="80" height="90" rx="10" fill="#f59e0b"/><rect x="85" y="165" width="50" height="20" rx="6" fill="#fbbf24"/><circle cx="220" cy="215" r="34" fill="#10b981"/><circle cx="260" cy="235" r="28" fill="#34d399"/><rect x="180" y="235" width="130" height="32" rx="8" fill="#059669"/><path d="M60 280h280" stroke="#a7f3d0" stroke-width="3" opacity=".45"/>`,
  },
  {
    file: 'streetlight.svg',
    title: 'Street lighting',
    from: '#1e3a8a',
    to: '#0f172a',
    accent: '#fde68a',
    scene: `<rect x="190" y="70" width="10" height="210" fill="#64748b"/><path d="M195 80 q80 0 80 60" stroke="#64748b" stroke-width="10" fill="none"/><circle cx="275" cy="150" r="28" fill="#fef3c7" opacity=".25"/><circle cx="275" cy="150" r="14" fill="#fde68a"/><path d="M40 280h320" stroke="#475569" stroke-width="6"/><circle cx="80" cy="230" r="18" fill="#1e293b"/><circle cx="120" cy="245" r="14" fill="#1e293b"/>`,
  },
  {
    file: 'water.svg',
    title: 'Water supply',
    from: '#0e7490',
    to: '#083344',
    accent: '#67e8f9',
    scene: `<rect x="50" y="150" width="310" height="36" rx="18" fill="#155e75"/><rect x="110" y="186" width="24" height="60" fill="#0e7490"/><path d="M240 186 q-10 34 4 48 q16-16 8-48" fill="#22d3ee"/><path d="M268 186 q-6 24 2 36 q10-12 5-36" fill="#67e8f9" opacity=".8"/><circle cx="90" cy="168" r="5" fill="#a5f3fc"/><circle cx="300" cy="120" r="20" fill="none" stroke="#67e8f9" stroke-width="3" opacity=".5"/><path d="M60 270h300" stroke="#164e63" stroke-width="4"/>`,
  },
  {
    file: 'drainage.svg',
    title: 'Drainage',
    from: '#3f6212',
    to: '#1a2e05',
    accent: '#bef264',
    scene: `<rect x="50" y="180" width="300" height="70" rx="6" fill="#4d7c0f"/><g stroke="#84cc16" stroke-width="4">${Array.from({ length: 9 }, (_, i) => `<line x1="${68 + i * 32}" y1="188" x2="${68 + i * 32}" y2="242"/>`).join('')}</g><path d="M40 255 q80-24 160 0 t160 0" stroke="#65a30d" stroke-width="2" fill="none"/><path d="M70 145 q20-20 40 0 q20-20 40 0" stroke="#a3e635" stroke-width="3" fill="none" opacity=".55"/>`,
  },
  {
    file: 'park.svg',
    title: 'Parks and environment',
    from: '#166534',
    to: '#052e16',
    accent: '#86efac',
    scene: `<rect x="60" y="250" width="280" height="30" rx="6" fill="#3f6212"/><circle cx="140" cy="170" r="52" fill="#15803d"/><circle cx="200" cy="155" r="60" fill="#16a34a"/><circle cx="260" cy="180" r="46" fill="#22c55e"/><rect x="190" y="200" width="18" height="55" fill="#78350f"/><rect x="90" y="225" width="60" height="10" rx="4" fill="#a16207"/><rect x="90" y="235" width="10" height="20" fill="#a16207"/><rect x="140" y="235" width="10" height="20" fill="#a16207"/>`,
  },
  {
    file: 'safety.svg',
    title: 'Public safety',
    from: '#7f1d1d',
    to: '#1f0707',
    accent: '#fca5a5',
    scene: `<path d="M200 80 L290 120 L278 228 Q200 285 122 228 L110 120 Z" fill="#dc2626" opacity=".85"/><rect x="190" y="130" width="20" height="70" rx="8" fill="#fff7ed"/><circle cx="200" cy="225" r="12" fill="#fff7ed"/><path d="M50 270h300" stroke="#7f1d1d" stroke-width="4"/>`,
  },
];

function seedImages() {
  const dir = join(process.cwd(), process.env.UPLOAD_DIR || 'uploads', 'seed');
  mkdirSync(dir, { recursive: true });
  for (const theme of imageThemes) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${theme.from}"/><stop offset="1" stop-color="${theme.to}"/></linearGradient></defs>
<rect width="400" height="300" fill="url(#g)"/>
<circle cx="335" cy="55" r="48" fill="${theme.accent}" opacity=".12"/>
${theme.scene}
<rect x="16" y="16" width="142" height="30" rx="8" fill="#000" opacity=".35"/>
<text x="28" y="36" font-family="Arial, sans-serif" font-size="13" fill="#ffffff" opacity=".9">SMART CIVIC</text>
</svg>`;
    writeFileSync(join(dir, theme.file), svg);
  }
}

type SeedUser = {
  key: string;
  name: string;
  email: string;
  role: Role;
  password: string;
  status?: UserStatus;
  department?: string;
  phone?: string;
  employeeId?: string;
  zone?: string;
  skills?: string[];
  city?: string;
  ward?: string;
  pendingReason?: string;
};

const seedUsers: SeedUser[] = [
  { key: 'super', name: 'Super Administrator', email: 'superadmin@smartcivic.gov', role: Role.ADMIN, password: 'SuperAdmin@123', phone: '+91 90000 00001' },
  { key: 'admin', name: 'Priya Raman', email: 'admin@smartcivic.gov', role: Role.ADMIN, password: 'Admin@123', phone: '+91 90000 00002' },
  { key: 'admin2', name: 'Mohan Das', email: 'admin2@smartcivic.gov', role: Role.ADMIN, password: 'Admin@123', status: UserStatus.PENDING },
  { key: 'officer', name: 'Arun Kumar', email: 'officer@smartcivic.gov', role: Role.OFFICER, password: 'Officer@123', department: 'PWD', employeeId: 'OFF-1001', phone: '+91 90000 10001' },
  { key: 'officerWater', name: 'Meena Selvam', email: 'water.officer@smartcivic.gov', role: Role.OFFICER, password: 'Officer@123', department: 'WSD', employeeId: 'OFF-1002', phone: '+91 90000 10002' },
  { key: 'officerSanitation', name: 'Karthik Raja', email: 'sanitation.officer@smartcivic.gov', role: Role.OFFICER, password: 'Officer@123', department: 'SAND', employeeId: 'OFF-1003', phone: '+91 90000 10003' },
  { key: 'officerElec', name: 'Nisha Banu', email: 'electricity.officer@smartcivic.gov', role: Role.OFFICER, password: 'Officer@123', department: 'ELEC', employeeId: 'OFF-1004', phone: '+91 90000 10004' },
  { key: 'officerParks', name: 'Dinesh Raj', email: 'parks.officer@smartcivic.gov', role: Role.OFFICER, password: 'Officer@123', department: 'PARKS', employeeId: 'OFF-1005', phone: '+91 90000 10005' },
  { key: 'officerPending', name: 'Divya Prakash', email: 'pending.officer@smartcivic.gov', role: Role.OFFICER, password: 'Officer@123', status: UserStatus.PENDING, department: 'ELEC', employeeId: 'OFF-1099' },
  { key: 'worker', name: 'Suresh Babu', email: 'worker@smartcivic.gov', role: Role.WORKER, password: 'Worker@123', department: 'PWD', employeeId: 'WRK-2001', zone: 'Zone 4, Anna Nagar', phone: '+91 90000 20001', skills: ['Road repair', 'Paving'] },
  { key: 'workerSan', name: 'Lakshmi Devi', email: 'sanitation.worker@smartcivic.gov', role: Role.WORKER, password: 'Worker@123', department: 'SAND', employeeId: 'WRK-2002', zone: 'Zone 2, T. Nagar', phone: '+91 90000 20002', skills: ['Waste collection', 'Drainage'] },
  { key: 'workerWater', name: 'Vijay Anand', email: 'water.worker@smartcivic.gov', role: Role.WORKER, password: 'Worker@123', department: 'WSD', employeeId: 'WRK-2003', zone: 'Zone 5, Adyar', phone: '+91 90000 20003', skills: ['Pipe fitting', 'Leak repair'] },
  { key: 'workerElec', name: 'Ravi Shankar', email: 'electricity.worker@smartcivic.gov', role: Role.WORKER, password: 'Worker@123', department: 'ELEC', employeeId: 'WRK-2004', zone: 'Zone 3, Velachery', phone: '+91 90000 20004', skills: ['Electrical', 'Street lighting'] },
  { key: 'workerParks', name: 'Deepa Rani', email: 'parks.worker@smartcivic.gov', role: Role.WORKER, password: 'Worker@123', department: 'PARKS', employeeId: 'WRK-2005', zone: 'Zone 8, Besant Nagar', phone: '+91 90000 20005', skills: ['Gardening', 'Maintenance'] },
  { key: 'workerPending', name: 'Ajith Kumar', email: 'pending.worker@smartcivic.gov', role: Role.WORKER, password: 'Worker@123', status: UserStatus.PENDING, department: 'SAND', employeeId: 'WRK-2099' },
  { key: 'citizen', name: 'Ananya Krishnan', email: 'citizen@smartcivic.gov', role: Role.CITIZEN, password: 'Citizen@123', phone: '+91 90000 30001', city: 'Chennai', ward: 'Ward 12, Anna Nagar' },
  { key: 'citizen2', name: 'Rahul Verma', email: 'rahul@example.com', role: Role.CITIZEN, password: 'Citizen@123', phone: '+91 90000 30002', city: 'Chennai', ward: 'Ward 7, T. Nagar' },
  { key: 'citizen3', name: 'Fathima Noor', email: 'fathima@example.com', role: Role.CITIZEN, password: 'Citizen@123', phone: '+91 90000 30003', city: 'Chennai', ward: 'Ward 5, Adyar' },
  { key: 'citizen4', name: 'Kavin Selvam', email: 'kavin@example.com', role: Role.CITIZEN, password: 'Citizen@123', phone: '+91 90000 30004', city: 'Chennai', ward: 'Ward 3, Velachery' },
];

const departments = [
  { code: 'PWD', name: 'Public Works Department', nameTa: 'பொதுப்பணித் துறை', description: 'Roads, pavements, public buildings and civic infrastructure.', contactEmail: 'pwd@smartcivic.gov', contactPhone: '+91 44 2530 1001' },
  { code: 'WSD', name: 'Water Supply Department', nameTa: 'குடிநீர் வழங்கல் துறை', description: 'Drinking water supply, pipelines and public taps.', contactEmail: 'water@smartcivic.gov', contactPhone: '+91 44 2530 1002' },
  { code: 'SAND', name: 'Sanitation & Waste Management', nameTa: 'துப்புரவு மற்றும் கழிவு மேலாண்மை', description: 'Solid waste, street cleaning, drains and public hygiene.', contactEmail: 'sanitation@smartcivic.gov', contactPhone: '+91 44 2530 1003' },
  { code: 'ELEC', name: 'Electricity & Street Lighting', nameTa: 'மின்சாரம் மற்றும் தெரு விளக்கு', description: 'Streetlights, public electrical safety and lighting.', contactEmail: 'electricity@smartcivic.gov', contactPhone: '+91 44 2530 1004' },
  { code: 'PARKS', name: 'Parks & Environment', nameTa: 'பூங்காக்கள் மற்றும் சுற்றுச்சூழல்', description: 'Public parks, trees, playgrounds and green spaces.', contactEmail: 'parks@smartcivic.gov', contactPhone: '+91 44 2530 1005' },
  { code: 'SAFE', name: 'Public Safety & Emergency', nameTa: 'பொது பாதுகாப்பு மற்றும் அவசரம்', description: 'Immediate public safety hazards and emergency coordination.', contactEmail: 'safety@smartcivic.gov', contactPhone: '+91 44 2530 1006' },
];

const categories = [
  { code: 'road-damage', name: 'Road damage & potholes', nameTa: 'சாலை சேதம் மற்றும் குழிகள்', dept: 'PWD', icon: 'construction', slaHours: 48 },
  { code: 'water-leakage', name: 'Water leakage & supply', nameTa: 'நீர் கசிவு மற்றும் விநியோகம்', dept: 'WSD', icon: 'droplets', slaHours: 24 },
  { code: 'garbage', name: 'Garbage & waste', nameTa: 'குப்பை மற்றும் கழிவு', dept: 'SAND', icon: 'trash-2', slaHours: 24 },
  { code: 'streetlight', name: 'Street lighting', nameTa: 'தெரு விளக்குகள்', dept: 'ELEC', icon: 'lightbulb', slaHours: 12 },
  { code: 'drainage', name: 'Drainage & sewage', nameTa: 'வடிகால் மற்றும் சாக்கடை', dept: 'SAND', icon: 'waves', slaHours: 36 },
  { code: 'park-maintenance', name: 'Parks & trees', nameTa: 'பூங்காக்கள் மற்றும் மரங்கள்', dept: 'PARKS', icon: 'trees', slaHours: 72 },
  { code: 'public-safety', name: 'Public safety hazard', nameTa: 'பொது பாதுகாப்பு ஆபத்து', dept: 'SAFE', icon: 'triangle-alert', slaHours: 8 },
  { code: 'other', name: 'Other civic issue', nameTa: 'மற்ற குடிமைப் பிரச்சினை', dept: 'PWD', icon: 'circle-help', slaHours: 72 },
];

const imageFor: Record<string, string> = {
  'road-damage': 'road.svg',
  'streetlight': 'streetlight.svg',
  'garbage': 'garbage.svg',
  'water-leakage': 'water.svg',
  'drainage': 'drainage.svg',
  'park-maintenance': 'park.svg',
  'public-safety': 'safety.svg',
  'other': 'road.svg',
};

type SeedComplaint = {
  title: string;
  description: string;
  category: string;
  status: ComplaintStatus;
  priority: Priority;
  citizen: string;
  lat: number;
  lng: number;
  address: string;
  ward: string;
  days: number;
  workerKey?: string;
  resolvedAfterHours?: number;
};

const complaints: SeedComplaint[] = [
  { title: 'Large pothole near Anna Nagar bus stop', description: 'A deep pothole has formed at the bus bay. Two-wheelers are swerving into traffic and it fills with water when it rains. Please repair it urgently.', category: 'road-damage', status: 'SUBMITTED', priority: 'HIGH', citizen: 'citizen', lat: 13.0852, lng: 80.2101, address: '2nd Avenue, Anna Nagar West, Chennai', ward: 'Ward 12, Anna Nagar', days: 1 },
  { title: 'Streetlight not working on 3rd Avenue', description: 'The streetlight outside house number 42 has been dark for five nights. The footpath is used by school children in the early morning.', category: 'streetlight', status: 'ASSIGNED_TO_WORKER', priority: 'HIGH', citizen: 'citizen2', lat: 13.0418, lng: 80.2337, address: '3rd Avenue, T. Nagar, Chennai', ward: 'Ward 7, T. Nagar', days: 4, workerKey: 'workerElec' },
  { title: 'Garbage not collected for four days', description: 'Waste bins near the vegetable market are overflowing. Bad smell and stray animals are creating a health hazard for nearby shops.', category: 'garbage', status: 'ASSIGNED_TO_WORKER', priority: 'HIGH', citizen: 'citizen3', lat: 13.0067, lng: 80.2570, address: 'Market Road, Adyar, Chennai', ward: 'Ward 5, Adyar', days: 6, workerKey: 'workerSan' },
  { title: 'Water pipeline leaking on Kamaraj Street', description: 'Clean drinking water is gushing out from a damaged pipeline for the last two days. The road is getting eroded and water is being wasted.', category: 'water-leakage', status: 'IN_PROGRESS', priority: 'HIGH', citizen: 'citizen', lat: 13.0827, lng: 80.2707, address: 'Kamaraj Street, Egmore, Chennai', ward: 'Ward 9, Egmore', days: 3, workerKey: 'workerWater' },
  { title: 'Blocked storm drain causing flooding', description: 'The storm water drain is blocked with plastic and silt. The whole street floods knee-deep after 20 minutes of rain. Shopkeepers cannot open their shutters.', category: 'drainage', status: 'COMPLETED_PENDING_REVIEW', priority: 'CRITICAL', citizen: 'citizen2', lat: 13.0569, lng: 80.2425, address: 'GN Chetty Road, T. Nagar, Chennai', ward: 'Ward 7, T. Nagar', days: 5, workerKey: 'workerSan' },
  { title: 'Broken park bench and overgrown shrubs', description: 'A bench inside the community park is broken with sharp edges exposed. Shrubs along the walking track are overgrown and block visibility.', category: 'park-maintenance', status: 'RESOLVED', priority: 'LOW', citizen: 'citizen2', lat: 13.0012, lng: 80.2668, address: 'Besant Nagar Beach Park, Chennai', ward: 'Ward 8, Besant Nagar', days: 34, workerKey: 'workerParks', resolvedAfterHours: 58 },
  { title: 'Exposed live wire near primary school', description: 'A snapped overhead cable is hanging at chest height near the school gate. Children walk under it every morning. This is extremely dangerous.', category: 'public-safety', status: 'RESOLVED', priority: 'CRITICAL', citizen: 'citizen3', lat: 13.0359, lng: 80.2480, address: 'School Lane, T. Nagar, Chennai', ward: 'Ward 7, T. Nagar', days: 26, resolvedAfterHours: 9 },
  { title: 'Illegal dumping near lake bund', description: 'Construction debris is being dumped on the lake bund every night. It blocks the walking path and is beginning to enter the water body.', category: 'garbage', status: 'RESOLVED', priority: 'MEDIUM', citizen: 'citizen4', lat: 12.9992, lng: 80.2537, address: 'Adyar Lake Bund, Chennai', ward: 'Ward 5, Adyar', days: 48, workerKey: 'workerSan', resolvedAfterHours: 30 },
  { title: 'Road damaged after utility digging', description: 'The road was dug up for cable work two weeks ago and never restored. There is a deep trench across the carriageway near the junction.', category: 'road-damage', status: 'VERIFIED', priority: 'HIGH', citizen: 'citizen4', lat: 13.0018, lng: 80.2402, address: 'Velachery Main Road, Chennai', ward: 'Ward 3, Velachery', days: 7 },
  { title: 'No water supply in Ward 7 for three days', description: 'Households on our street have received no piped water since Monday. We are buying tanker water. Please check the main valve or pump.', category: 'water-leakage', status: 'ASSIGNED_TO_DEPARTMENT', priority: 'HIGH', citizen: 'citizen3', lat: 13.0462, lng: 80.2386, address: 'Ranganathan Street, T. Nagar, Chennai', ward: 'Ward 7, T. Nagar', days: 4 },
  { title: 'Streetlight flickering all night', description: 'The LED streetlight at the corner of the lane flickers continuously after 8 pm. It is bright enough to disturb nearby homes but not useful for walking.', category: 'streetlight', status: 'ACCEPTED', priority: 'LOW', citizen: 'citizen', lat: 13.0849, lng: 80.2189, address: 'Santhome Salai, Anna Nagar, Chennai', ward: 'Ward 12, Anna Nagar', days: 3, workerKey: 'workerElec' },
  { title: 'Pothole on Gandhi Road has reopened', description: 'The pothole was patched last month but the patch has already broken away. It is deeper now and collect rainwater.', category: 'road-damage', status: 'REOPENED', priority: 'MEDIUM', citizen: 'citizen2', lat: 13.0108, lng: 80.2203, address: 'Gandhi Road, Velachery, Chennai', ward: 'Ward 3, Velachery', days: 22 },
  { title: 'Drainage overflow near vegetable market', description: 'Sewage water is overflowing on the road near the market entrance. Vendors have placed bricks to walk and the smell is unbearable.', category: 'drainage', status: 'ASSIGNED_TO_DEPARTMENT', priority: 'HIGH', citizen: 'citizen4', lat: 13.0131, lng: 80.2350, address: 'Market Street, Saidapet, Chennai', ward: 'Ward 10, Saidapet', days: 2 },
  { title: 'Park lights not working after renovation', description: 'The newly renovated park has six lights that do not switch on. Women and children avoid the park after sunset.', category: 'park-maintenance', status: 'ON_HOLD', priority: 'MEDIUM', citizen: 'citizen', lat: 13.0042, lng: 80.2576, address: 'Kotturpuram Park, Chennai', ward: 'Ward 5, Adyar', days: 12 },
  { title: 'Dead tree branch hanging over footpath', description: 'A large dry branch is hanging over the footpath and touching the compound wall. It may fall during the next wind or rain.', category: 'park-maintenance', status: 'REJECTED', priority: 'MEDIUM', citizen: 'citizen3', lat: 13.0203, lng: 80.2566, address: 'Greenways Road, Chennai', ward: 'Ward 5, Adyar', days: 18 },
  { title: 'Garbage complaint at market road', description: 'Bins near the vegetable market are overflowing and waste was not collected for four days.', category: 'garbage', status: 'DUPLICATE', priority: 'HIGH', citizen: 'citizen4', lat: 13.0065, lng: 80.2568, address: 'Market Road, Adyar, Chennai', ward: 'Ward 5, Adyar', days: 5 },
  { title: 'Sidewalk tiles broken near metro station', description: 'Several pavement tiles are broken and raised, causing people to trip near the metro entrance. Senior citizens use this route daily.', category: 'road-damage', status: 'UNDER_VERIFICATION', priority: 'MEDIUM', citizen: 'citizen', lat: 13.0718, lng: 80.2262, address: 'Anna Nagar Metro Station, Chennai', ward: 'Ward 12, Anna Nagar', days: 2 },
  { title: 'Overflowing public bin at bus terminus', description: 'The only bin at the bus terminus is overflowing and waste is scattered across the platform. Passengers have nowhere to dispose of tickets and bottles.', category: 'garbage', status: 'ESCALATED', priority: 'HIGH', citizen: 'citizen2', lat: 13.0720, lng: 80.2760, address: 'Egmore Bus Terminus, Chennai', ward: 'Ward 9, Egmore', days: 8 },
  { title: 'Waterlogged pedestrian underpass', description: 'The pedestrian underpass near the railway station is filled with stagnant water. Commuters are forced to cross the busy road.', category: 'drainage', status: 'IN_PROGRESS', priority: 'HIGH', citizen: 'citizen4', lat: 13.0805, lng: 80.2760, address: 'Park Town, Chennai', ward: 'Ward 9, Egmore', days: 4, workerKey: 'workerSan' },
  { title: 'Damaged speed breaker near school', description: 'The speed breaker has crumbled and cars are speeding through the school zone. The markings are also faded.', category: 'road-damage', status: 'ASSIGNED_TO_WORKER', priority: 'HIGH', citizen: 'citizen3', lat: 13.0528, lng: 80.2265, address: 'School Zone, T. Nagar, Chennai', ward: 'Ward 7, T. Nagar', days: 9, workerKey: 'worker' },
  { title: 'Low water pressure in apartment block', description: 'Water reaches only the ground floor for the last week. Residents on the third and fourth floors are not getting any supply.', category: 'water-leakage', status: 'RESOLVED', priority: 'MEDIUM', citizen: 'citizen', lat: 13.0902, lng: 80.2070, address: 'Anna Nagar West Extension, Chennai', ward: 'Ward 12, Anna Nagar', days: 21, workerKey: 'workerWater', resolvedAfterHours: 36 },
  { title: 'Streetlight pole leaning dangerously', description: 'The pole outside the grocery shop is bent towards the road after a lorry hit it. It could fall on pedestrians.', category: 'streetlight', status: 'RESOLVED', priority: 'CRITICAL', citizen: 'citizen4', lat: 13.0330, lng: 80.2700, address: 'Royapettah High Road, Chennai', ward: 'Ward 6, Royapettah', days: 16, workerKey: 'workerElec', resolvedAfterHours: 7 },
  { title: 'Illegal construction debris on footpath', description: 'Sand and broken bricks from a construction site are spread across the footpath. Pedestrians are walking on the road.', category: 'other', status: 'RESOLVED', priority: 'MEDIUM', citizen: 'citizen2', lat: 13.0484, lng: 80.2500, address: 'Panagal Park, T. Nagar, Chennai', ward: 'Ward 7, T. Nagar', days: 40, resolvedAfterHours: 54 },
  { title: 'Mosquito breeding in stagnant water', description: 'Water has collected behind the abandoned plot for weeks. There are visible mosquito larvae and residents are falling sick.', category: 'drainage', status: 'RESOLVED', priority: 'HIGH', citizen: 'citizen3', lat: 13.0150, lng: 80.2450, address: 'Saidapet West, Chennai', ward: 'Ward 10, Saidapet', days: 52, workerKey: 'workerSan', resolvedAfterHours: 22 },
  { title: 'Broken play equipment in children park', description: 'The swing chain is broken and the slide has a sharp metal edge. Children continue to play on it.', category: 'park-maintenance', status: 'COMPLETED_PENDING_REVIEW', priority: 'MEDIUM', citizen: 'citizen', lat: 13.0031, lng: 80.2620, address: 'Besant Nagar Children Park, Chennai', ward: 'Ward 8, Besant Nagar', days: 7, workerKey: 'workerParks' },
  { title: 'Road cave-in near storm drain', description: 'A section of the road has caved in around the storm drain cover. It is wide enough to trap a two-wheeler wheel.', category: 'road-damage', status: 'ASSIGNED_TO_WORKER', priority: 'CRITICAL', citizen: 'citizen4', lat: 13.0440, lng: 80.2450, address: 'T. Nagar, Chennai', ward: 'Ward 7, T. Nagar', days: 11, workerKey: 'worker' },
  { title: 'Street dog menace near market', description: 'A pack of stray dogs gathers near the fish market every evening and has chased children. Requesting safe sterilisation and vaccination.', category: 'other', status: 'SUBMITTED', priority: 'MEDIUM', citizen: 'citizen2', lat: 13.0080, lng: 80.2490, address: 'Adyar Market, Chennai', ward: 'Ward 5, Adyar', days: 1 },
  { title: 'Broken water tap wasting water', description: 'A public tap near the temple has been running continuously for a week. Nobody is able to close it and water floods the street.', category: 'water-leakage', status: 'SUBMITTED', priority: 'MEDIUM', citizen: 'citizen', lat: 13.0777, lng: 80.2600, address: 'Choolai, Chennai', ward: 'Ward 9, Egmore', days: 1 },
  { title: 'Faded zebra crossing at school junction', description: 'The zebra crossing has faded completely. Vehicles do not stop at the crossing and children cross without any protection.', category: 'road-damage', status: 'RESOLVED', priority: 'HIGH', citizen: 'citizen3', lat: 13.0370, lng: 80.2400, address: 'T. Nagar School Junction, Chennai', ward: 'Ward 7, T. Nagar', days: 70, resolvedAfterHours: 44 },
  { title: 'Open drain cover near playground', description: 'A drain cover is missing next to the playground. Small children could fall into the open drain.', category: 'drainage', status: 'ASSIGNED_TO_WORKER', priority: 'CRITICAL', citizen: 'citizen', lat: 13.0285, lng: 80.2580, address: 'Mylapore, Chennai', ward: 'Ward 6, Royapettah', days: 5, workerKey: 'workerSan' },
];

function historyFlow(status: ComplaintStatus): ComplaintStatus[] {
  const base = [ComplaintStatus.SUBMITTED, ComplaintStatus.VERIFIED, ComplaintStatus.ASSIGNED_TO_DEPARTMENT];
  switch (status) {
    case 'SUBMITTED': return [ComplaintStatus.SUBMITTED];
    case 'UNDER_VERIFICATION': return [ComplaintStatus.SUBMITTED, ComplaintStatus.UNDER_VERIFICATION];
    case 'VERIFIED': return [ComplaintStatus.SUBMITTED, ComplaintStatus.VERIFIED];
    case 'ASSIGNED_TO_DEPARTMENT': return base;
    case 'ASSIGNED_TO_WORKER': return [...base, ComplaintStatus.ASSIGNED_TO_WORKER];
    case 'ACCEPTED': return [...base, ComplaintStatus.ASSIGNED_TO_WORKER, ComplaintStatus.ACCEPTED];
    case 'IN_PROGRESS': return [...base, ComplaintStatus.ASSIGNED_TO_WORKER, ComplaintStatus.ACCEPTED, ComplaintStatus.IN_PROGRESS];
    case 'COMPLETED_PENDING_REVIEW': return [...base, ComplaintStatus.ASSIGNED_TO_WORKER, ComplaintStatus.ACCEPTED, ComplaintStatus.IN_PROGRESS, ComplaintStatus.COMPLETED_PENDING_REVIEW];
    case 'RESOLVED': return [...base, ComplaintStatus.ASSIGNED_TO_WORKER, ComplaintStatus.ACCEPTED, ComplaintStatus.IN_PROGRESS, ComplaintStatus.COMPLETED_PENDING_REVIEW, ComplaintStatus.RESOLVED];
    case 'REJECTED': return [ComplaintStatus.SUBMITTED, ComplaintStatus.REJECTED];
    case 'REOPENED': return [...base, ComplaintStatus.ASSIGNED_TO_WORKER, ComplaintStatus.ACCEPTED, ComplaintStatus.IN_PROGRESS, ComplaintStatus.COMPLETED_PENDING_REVIEW, ComplaintStatus.RESOLVED, ComplaintStatus.REOPENED];
    case 'ESCALATED': return [...base, ComplaintStatus.ESCALATED];
    case 'ON_HOLD': return [...base, ComplaintStatus.ON_HOLD];
    case 'DUPLICATE': return [ComplaintStatus.SUBMITTED, ComplaintStatus.DUPLICATE];
    default: return [ComplaintStatus.SUBMITTED];
  }
}

async function main() {
  console.log('🌱 Seeding SMART CIVIC...');
  seedImages();

  await prisma.$transaction([
    prisma.complaintDuplicate.deleteMany(),
    prisma.aiPrediction.deleteMany(),
    prisma.complaintImage.deleteMany(),
    prisma.complaintProgress.deleteMany(),
    prisma.complaintFeedback.deleteMany(),
    prisma.complaintEscalation.deleteMany(),
    prisma.complaintStatusHistory.deleteMany(),
    prisma.complaintAssignment.deleteMany(),
    prisma.voiceTranscription.deleteMany(),
    prisma.aiChatMessage.deleteMany(),
    prisma.aiChatSession.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.workerLocation.deleteMany(),
    prisma.complaint.deleteMany(),
    prisma.userProfile.deleteMany(),
    prisma.user.deleteMany(),
    prisma.complaintCategory.deleteMany(),
    prisma.department.deleteMany(),
  ]);

  const deptMap = new Map<string, string>();
  for (const dept of departments) {
    const created = await prisma.department.create({ data: dept });
    deptMap.set(dept.code, created.id);
  }

  const catMap = new Map<string, { id: string; departmentId: string; slaHours: number; name: string }>();
  for (const cat of categories) {
    const departmentId = deptMap.get(cat.dept)!;
    const created = await prisma.complaintCategory.create({
      data: {
        code: cat.code,
        name: cat.name,
        nameTa: cat.nameTa,
        icon: cat.icon,
        slaHours: cat.slaHours,
        departmentId,
      },
    });
    catMap.set(cat.code, { id: created.id, departmentId, slaHours: cat.slaHours, name: cat.name });
  }

  const userMap = new Map<string, { id: string; role: Role; departmentId: string | null }>();
  for (const u of seedUsers) {
    const departmentId = u.department ? deptMap.get(u.department) : null;
    const passwordHash = bcrypt.hashSync(u.password, 10);
    const created = await prisma.user.create({
      data: {
        name: u.name,
        email: u.email,
        phone: u.phone,
        passwordHash,
        role: u.role,
        status: u.status || UserStatus.ACTIVE,
        departmentId,
        employeeId: u.employeeId,
        zone: u.zone,
        skills: u.skills || [],
        preferredLanguage: u.key === 'citizen2' ? 'ta' : 'en',
        approvedAt: (u.status || UserStatus.ACTIVE) === UserStatus.ACTIVE ? daysAgo(30) : null,
        lastLoginAt: daysAgo(Math.random() * 3),
        profile: {
          create: {
            address: u.city ? `${u.ward}, ${u.city}` : null,
            city: u.city || 'Chennai',
            ward: u.ward,
            bio: u.role === Role.CITIZEN ? 'Active citizen helping build a cleaner, safer neighbourhood.' : null,
          },
        },
      },
    });
    userMap.set(u.key, { id: created.id, role: created.role, departmentId: created.departmentId });
  }

  const adminIds = ['super', 'admin'].map((k) => userMap.get(k)!.id);
  const createdComplaints: Array<{ id: string; trackingId: string; title: string; status: ComplaintStatus; citizenKey: string; category: string; workerKey?: string; createdAt: Date }> = [];

  let sequence = 1001;
  for (const item of complaints) {
    const category = catMap.get(item.category)!;
    const citizen = userMap.get(item.citizen)!;
    const worker = item.workerKey ? userMap.get(item.workerKey) : null;
    const createdAt = daysAgo(item.days);
    const trackingId = `SC-26-${sequence++}`;
    const resolvedAt = item.resolvedAfterHours
      ? hoursAfter(createdAt, item.resolvedAfterHours)
      : null;
    const completedAt = item.status === 'COMPLETED_PENDING_REVIEW'
      ? hoursAfter(createdAt, 36)
      : resolvedAt;
    const dueAt = hoursAfter(createdAt, category.slaHours);
    const image = `${API_BASE}/uploads/seed/${imageFor[item.category]}`;
    const isResolved = item.status === 'RESOLVED';
    const isAssigned = ['ASSIGNED_TO_WORKER', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED_PENDING_REVIEW', 'RESOLVED', 'REOPENED'].includes(item.status);
    const progressPercent = item.status === 'IN_PROGRESS' ? 55 : item.status === 'ACCEPTED' ? 0 : 100;

    const complaint = await prisma.complaint.create({
      data: {
        trackingId,
        title: item.title,
        description: item.description,
        categoryId: category.id,
        departmentId: category.departmentId,
        reportedById: citizen.id,
        priority: item.priority,
        prioritySource: 'AI',
        latitude: item.lat,
        longitude: item.lng,
        address: item.address,
        ward: item.ward,
        status: item.status,
        createdAt,
        language: item.citizen === 'citizen2' ? 'ta' : 'en',
        aiCategory: item.category,
        aiCategoryConfidence: 0.82 + (sequence % 12) / 100,
        aiPriority: item.priority,
        aiPriorityConfidence: 0.71 + (sequence % 18) / 100,
        aiResolutionHours: category.slaHours,
        dueAt,
        resolvedAt,
        verifiedById: item.status !== 'SUBMITTED' && item.status !== 'REJECTED' ? userMap.get('admin')!.id : null,
        verifiedAt: item.status !== 'SUBMITTED' && item.status !== 'REJECTED' ? hoursAfter(createdAt, 4) : null,
        assignedWorkerId: isAssigned && worker ? worker.id : item.status === 'ACCEPTED' && worker ? worker.id : null,
        resolutionNote: isResolved ? 'Work completed, verified and approved by the department officer.' : null,
        rejectionReason: item.status === 'REJECTED' ? 'This location is maintained by a private association and falls outside municipal jurisdiction.' : null,
        isDuplicate: item.status === 'DUPLICATE',
        images: {
          create: [
            { url: image, kind: ImageKind.CITIZEN, caption: 'Citizen photo', aiLabel: item.category, aiConfidence: 0.86 },
            ...(isResolved || item.status === 'COMPLETED_PENDING_REVIEW' || item.status === 'IN_PROGRESS'
              ? [{ url: `${API_BASE}/uploads/seed/${imageFor[item.category]}`, kind: ImageKind.COMPLETION, caption: 'Completion evidence', uploadedById: worker?.id }]
              : []),
            ...(item.status === 'IN_PROGRESS'
              ? [{ url: `${API_BASE}/uploads/seed/${imageFor[item.category]}`, kind: ImageKind.PROGRESS, caption: 'Work in progress', uploadedById: worker?.id }]
              : []),
          ],
        },
      },
    });

    const flow = historyFlow(item.status);
    const actors: Record<string, string> = {
      SUBMITTED: citizen.id,
      UNDER_VERIFICATION: userMap.get('admin')!.id,
      VERIFIED: userMap.get('admin')!.id,
      ASSIGNED_TO_DEPARTMENT: userMap.get('admin')!.id,
      ASSIGNED_TO_WORKER: userMap.get('admin')!.id,
      ACCEPTED: worker?.id || userMap.get('admin')!.id,
      IN_PROGRESS: worker?.id || userMap.get('admin')!.id,
      COMPLETED_PENDING_REVIEW: worker?.id || userMap.get('admin')!.id,
      RESOLVED: userMap.get('officer')!.id,
      REJECTED: userMap.get('admin')!.id,
      REOPENED: citizen.id,
      ESCALATED: userMap.get('officer')!.id,
      ON_HOLD: userMap.get('officer')!.id,
      DUPLICATE: userMap.get('admin')!.id,
    };
    await prisma.complaintStatusHistory.createMany({
      data: flow.map((status, index) => ({
        complaintId: complaint.id,
        fromStatus: index === 0 ? null : flow[index - 1],
        toStatus: status,
        changedById: actors[status] || userMap.get('admin')!.id,
        note: status === ComplaintStatus.SUBMITTED ? 'Complaint submitted by citizen' : `Status changed to ${status.replaceAll('_', ' ').toLowerCase()}`,
        createdAt: hoursAfter(createdAt, index * 6 + 1),
      })),
    });

    if (item.status === 'ESCALATED') {
      await prisma.complaintEscalation.create({
        data: {
          complaintId: complaint.id,
          escalatedById: userMap.get('officer')!.id,
          level: 1,
          reason: 'Repeated overflow at a busy terminus; escalated for senior review and an additional collection round.',
          createdAt: hoursAfter(createdAt, 30),
        },
      });
    }

    if (isAssigned && worker) {
      await prisma.complaintAssignment.create({
        data: {
          complaintId: complaint.id,
          workerId: worker.id,
          assignedById: userMap.get('officer')!.id,
          departmentId: category.departmentId,
          status: item.status === 'RESOLVED' ? AssignmentStatus.COMPLETED : AssignmentStatus.ACTIVE,
          assignedAt: hoursAfter(createdAt, 10),
          note: 'Assigned by department officer',
        },
      });
    }

    if (['IN_PROGRESS', 'COMPLETED_PENDING_REVIEW', 'RESOLVED'].includes(item.status) && worker) {
      await prisma.complaintProgress.create({
        data: {
          complaintId: complaint.id,
          workerId: worker.id,
          note: 'Site inspected, materials arranged and repair work started.',
          percent: 45,
          createdAt: hoursAfter(createdAt, 20),
        },
      });
      if (item.status !== 'IN_PROGRESS') {
        await prisma.complaintProgress.create({
          data: {
            complaintId: complaint.id,
            workerId: worker.id,
            note: 'Work completed and site cleaned. Completion photos uploaded for officer review.',
            percent: 100,
            createdAt: completedAt || hoursAfter(createdAt, 40),
          },
        });
      }
    }

    if (isResolved) {
      await prisma.complaintFeedback.create({
        data: {
          complaintId: complaint.id,
          rating: sequence % 4 === 0 ? 4 : 5,
          comment: 'The team responded quickly and the area is clean now. Thank you SMART CIVIC!',
          createdById: citizen.id,
          createdAt: hoursAfter(resolvedAt || createdAt, 8),
        },
      });
    }

    await prisma.aiPrediction.createMany({
      data: [
        {
          complaintId: complaint.id,
          type: 'TEXT_CLASSIFICATION',
          label: item.category,
          confidence: 0.78 + (sequence % 15) / 100,
          metadata: { language: 'en', model: 'smart-civic-ai' },
        },
        {
          complaintId: complaint.id,
          type: 'PRIORITY_PREDICTION',
          label: item.priority,
          confidence: 0.7 + (sequence % 20) / 100,
          metadata: { source: 'AI' },
        },
        {
          complaintId: complaint.id,
          type: 'RESOLUTION_PREDICTION',
          label: `${category.slaHours} hours`,
          confidence: 0.62,
          metadata: { resolutionHours: category.slaHours },
        },
      ],
    });

    createdComplaints.push({
      id: complaint.id,
      trackingId,
      title: item.title,
      status: item.status,
      citizenKey: item.citizen,
      category: item.category,
      workerKey: item.workerKey,
      createdAt,
    });
  }

  // Duplicate link for the duplicate demo complaint.
  const duplicateComplaint = createdComplaints.find((c) => c.status === 'DUPLICATE');
  const originalGarbage = createdComplaints.find((c) => c.title === 'Garbage not collected for four days');
  if (duplicateComplaint && originalGarbage) {
    await prisma.complaintDuplicate.create({
      data: {
        complaintId: duplicateComplaint.id,
        duplicateOfId: originalGarbage.id,
        score: 0.91,
        status: 'CONFIRMED',
        reviewedById: userMap.get('admin')!.id,
      },
    });
    await prisma.aiPrediction.create({
      data: {
        complaintId: duplicateComplaint.id,
        type: 'DUPLICATE_DETECTION',
        label: 'confirmed_duplicate',
        confidence: 0.91,
        metadata: { duplicateOfId: originalGarbage.id },
      },
    });
  }

  // Voice transcription example
  const voiceComplaint = createdComplaints.find((c) => c.citizenKey === 'citizen');
  if (voiceComplaint) {
    await prisma.voiceTranscription.create({
      data: {
        userId: userMap.get('citizen')!.id,
        complaintId: voiceComplaint.id,
        text: 'There is a large pothole near the Anna Nagar bus stop and two-wheelers are swerving into traffic.',
        language: 'en',
        confidence: 0.93,
        durationSec: 11.4,
        provider: 'browser',
      },
    });
  }

  // Chatbot conversation example
  const chat = await prisma.aiChatSession.create({
    data: {
      userId: userMap.get('citizen')!.id,
      title: 'How do I track my complaint?',
      language: 'en',
    },
  });
  await prisma.aiChatMessage.createMany({
    data: [
      { sessionId: chat.id, role: 'user', content: 'How do I track my complaint?' },
      {
        sessionId: chat.id,
        role: 'assistant',
        content:
          'Open **My Complaints** to see every report with a live status timeline, or use **Track Complaint** on the home page with your SC-XXXXXXXX tracking ID. You can also ask me about what each status means.',
      },
    ],
  });

  // Notifications for each demo role
  const notificationData = [
    {
      userId: userMap.get('citizen')!.id,
      title: 'Welcome to SMART CIVIC',
      body: 'Report civic issues with photos and location, then track resolution in real time.',
      type: 'INFO',
      link: '/citizen/dashboard',
      readAt: null,
      createdAt: daysAgo(10),
    },
    {
      userId: userMap.get('citizen')!.id,
      title: 'Your complaint SC-26-1004 is in progress',
      body: 'The field worker has started repairing the leaking pipeline and added progress photos.',
      type: 'PROGRESS',
      link: `/citizen/complaints/${createdComplaints.find((c) => c.title.startsWith('Water pipeline'))?.id}`,
      readAt: null,
      createdAt: daysAgo(1),
    },
    {
      userId: userMap.get('citizen')!.id,
      title: 'Complaint resolved',
      body: 'Complaint SC-26-1006 was resolved. Please rate the service.',
      type: 'SUCCESS',
      link: `/citizen/complaints/${createdComplaints.find((c) => c.title.startsWith('Low water'))?.id}`,
      readAt: daysAgo(2),
      createdAt: daysAgo(3),
    },
    {
      userId: userMap.get('worker')!.id,
      title: 'Task assigned',
      body: 'A damaged speed breaker near a school has been assigned to you.',
      type: 'ASSIGNMENT',
      link: `/worker/tasks/${createdComplaints.find((c) => c.title.startsWith('Damaged speed breaker'))?.id}`,
      readAt: null,
      createdAt: daysAgo(1),
    },
    {
      userId: userMap.get('worker')!.id,
      title: 'New critical task',
      body: 'Road cave-in near storm drain needs immediate attention.',
      type: 'ALERT',
      link: `/worker/tasks/${createdComplaints.find((c) => c.title.startsWith('Road cave-in'))?.id}`,
      readAt: null,
      createdAt: daysAgo(3),
    },
    {
      userId: userMap.get('officer')!.id,
      title: 'Completion awaiting review',
      body: 'A field worker submitted completion evidence for a critical drainage complaint.',
      type: 'REVIEW',
      link: `/officer/complaints/${createdComplaints.find((c) => c.title.startsWith('Blocked storm drain'))?.id}`,
      readAt: null,
      createdAt: daysAgo(1),
    },
    {
      userId: userMap.get('admin')!.id,
      title: 'New access requests',
      body: 'Pending administrator, officer and worker registrations are waiting for approval.',
      type: 'APPROVAL',
      link: '/admin/users?status=PENDING',
      readAt: null,
      createdAt: daysAgo(1),
    },
    {
      userId: userMap.get('admin')!.id,
      title: 'Complaint escalated',
      body: 'An overflowing public bin at Egmore bus terminus was escalated by the department officer.',
      type: 'WARNING',
      link: `/admin/complaints/${createdComplaints.find((c) => c.title.startsWith('Overflowing public bin'))?.id}`,
      readAt: null,
      createdAt: daysAgo(2),
    },
  ];
  await prisma.notification.createMany({ data: notificationData.filter((n) => n.userId) });

  // Worker last-known locations
  const workerKeys = ['worker', 'workerSan', 'workerWater', 'workerElec', 'workerParks'];
  for (const [i, key] of workerKeys.entries()) {
    const w = userMap.get(key)!;
    await prisma.workerLocation.createMany({
      data: [0, 1, 2].map((j) => ({
        workerId: w.id,
        latitude: 13.0827 + (i - 2) * 0.012 + j * 0.001,
        longitude: 80.2707 + (i - 2) * 0.010,
        accuracy: 8 + j * 3,
        createdAt: new Date(now - j * 30 * 60 * 1000),
      })),
    });
  }

  // Audit trail
  await prisma.auditLog.createMany({
    data: [
      ...adminIds.map((id) => ({
        actorId: id,
        action: 'LOGIN',
        entity: 'User',
        entityId: id,
        metadata: { role: 'ADMIN' },
        ip: '127.0.0.1',
        createdAt: daysAgo(1),
      })),
      {
        actorId: userMap.get('admin')!.id,
        action: 'ASSIGN_DEPARTMENT',
        entity: 'Complaint',
        entityId: createdComplaints[0]?.id,
        metadata: { department: 'PWD' },
        createdAt: daysAgo(2),
      },
      {
        actorId: userMap.get('admin')!.id,
        action: 'APPROVE_COMPLETION',
        entity: 'Complaint',
        entityId: createdComplaints[5]?.id,
        metadata: { resolution: 'approved' },
        createdAt: daysAgo(4),
      },
    ],
  });

  console.log(`✅ Seeded ${departments.length} departments, ${categories.length} categories, ${seedUsers.length} users and ${complaints.length} complaints.`);
  console.log('   Admin:    admin@smartcivic.gov / Admin@123');
  console.log('   Super:    superadmin@smartcivic.gov / SuperAdmin@123');
  console.log('   Officer:  officer@smartcivic.gov / Officer@123');
  console.log('   Worker:   worker@smartcivic.gov / Worker@123');
  console.log('   Citizen:  citizen@smartcivic.gov / Citizen@123');
  console.log('   Pending:  pending.officer@smartcivic.gov / Officer@123');
}

if (process.env.SEED_IMAGES_ONLY === '1') {
  seedImages();
  console.log('Generated seed images only; database untouched.');
  process.exit(0);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
