import type { Disaster } from './types'

// --- Admin dataset (pending / sent / held) ---
export const ADMIN_EVENTS: Disaster[] = [
  {
    id: 1,
    title: 'Magnitude 6.8 earthquake in Sindhupalchok',
    type: 'earthquake',
    country: 'Nepal',
    location: 'Sindhupalchok',
    event_date: '2026-12-03',
    summary:
      'A magnitude 6.8 earthquake struck Sindhupalchok district. At least 14 people have died and several buildings collapsed. Rescue teams are on site and aftershocks continue.',
    sources: [
      { domain: 'kathmandupost.com', title: 'Quake hits Sindhupalchok' },
      { domain: 'reuters.com', title: 'Strong quake jolts Nepal' },
      { domain: 'earthquake.usgs.gov', title: 'USGS: M6.8 Nepal' },
    ],
    verification: {
      confidence: 0.91,
      reasoning:
        'Three independent sources, including USGS, agree on location, magnitude and date.',
    },
    urgency: { level: 'high' as const },
    status: 'pending' as const,
    sentAt: Date.now() - 100 * 3600e3,
  },
  {
    id: 5,
    title: 'Cloudburst floods villages in Chamoli',
    type: 'flood',
    country: 'India',
    location: 'Chamoli, Uttarakhand',
    event_date: '2026-12-03',
    summary:
      'A cloudburst sent flash floods through villages in Chamoli. Nine people have died and about 30 are missing. A national highway is blocked by debris.',
    sources: [
      { domain: 'thehindu.com', title: 'Chamoli cloudburst: 9 dead' },
      { domain: 'ndtv.com', title: 'Rescue under way in Chamoli' },
    ],
    verification: {
      confidence: 0.85,
      reasoning:
        'Two trusted outlets agree on place, date and casualty figures.',
    },
    urgency: { level: 'high' as const },
    status: 'pending' as const,
    sentAt: Date.now() - 200 * 3600e3,
  },
  {
    id: 2,
    title: 'Brahmaputra floods displace thousands in Assam',
    type: 'flood',
    country: 'India',
    location: 'Dibrugarh, Assam',
    event_date: '2026-12-02',
    summary:
      'Heavy rain pushed the Brahmaputra over its banks in Dibrugarh. More than 20,000 people have moved to relief camps. No deaths are confirmed.',
    sources: [
      { domain: 'thehindu.com', title: 'Assam floods worsen' },
      { domain: 'ndtv.com', title: 'Dibrugarh under water' },
    ],
    verification: {
      confidence: 0.82,
      reasoning: 'Two trusted outlets report the same event and date.',
    },
    urgency: { level: 'moderate' as const },
    status: 'pending' as const,
    sentAt: Date.now() - 300 * 3600e3,
  },
  {
    id: 3,
    title: 'Landslide buries village in Sichuan',
    type: 'landslide',
    country: 'China',
    location: 'Aba Prefecture, Sichuan',
    event_date: '2026-12-01',
    summary:
      'A landslide after days of rain buried part of a mountain village. More than 100 people are dead or missing. Rescue efforts continue.',
    sources: [
      { domain: 'xinhuanet.com', title: 'Landslide in Sichuan' },
      { domain: 'scmp.com', title: 'Rescuers search Sichuan village' },
      { domain: 'bbc.com', title: 'China landslide' },
    ],
    verification: {
      confidence: 0.88,
      reasoning:
        'Multiple trusted outlets agree and casualty counts are consistent.',
    },
    urgency: { level: 'critical' as const },
    status: 'sent' as const,
    sentAt: Date.now() - 400 * 3600e3,
  },
  {
    id: 4,
    title: 'Glacial lake outburst damages Mustang trail',
    type: 'glacial_lake_outburst',
    country: 'Nepal',
    location: 'Mustang',
    event_date: '2026-11-30',
    summary:
      'A small glacial lake outburst washed out a footbridge and part of a trail. No casualties were reported.',
    sources: [
      { domain: 'risingnepaldaily.com', title: 'GLOF damages trail' },
      { domain: 'onlinekhabar.com', title: 'Mustang GLOF' },
    ],
    verification: {
      confidence: 0.76,
      reasoning: 'Two local outlets agree, with limited detail.',
    },
    urgency: { level: 'moderate' as const },
    status: 'held' as const,
    sentAt: Date.now() - 500 * 3600e3,
  },
]

// --- Citizen dataset (events the admin chose to send) ---
export const CITIZEN_EVENTS: Disaster[] = [
  {
    id: 3,
    title: 'Landslide buries village in Sichuan',
    type: 'landslide',
    country: 'China',
    location: 'Aba Prefecture, Sichuan',
    event_date: '2026-12-01',
    summary:
      'A landslide after days of rain buried part of a mountain village. More than 100 people are dead or missing. Rescue efforts continue.',
    sources: [
      { domain: 'xinhuanet.com', title: 'Xinhua' },
      { domain: 'scmp.com', title: 'SCMP' },
      { domain: 'bbc.com', title: 'BBC' },
    ],
    verification: {
      confidence: 0.9,
      reasoning: 'Multiple trusted outlets agree.',
    },
    urgency: { level: 'critical' },
    status: 'sent',
    sentAt: Date.now() - 20 * 3600e3,
  },
  {
    id: 1,
    title: 'Magnitude 6.8 earthquake in Sindhupalchok',
    type: 'earthquake',
    country: 'Nepal',
    location: 'Sindhupalchok',
    event_date: '2026-12-03',
    summary:
      'A magnitude 6.8 earthquake struck Sindhupalchok district. At least 14 people have died and several buildings collapsed. Rescue teams are on site and aftershocks continue.',
    sources: [
      { domain: 'kathmandupost.com', title: 'Kathmandu Post' },
      { domain: 'reuters.com', title: 'Reuters' },
      { domain: 'earthquake.usgs.gov', title: 'USGS' },
    ],
    verification: { confidence: 0.85, reasoning: 'Two outlets agree.' },
    urgency: { level: 'high' },
    status: 'sent',
    sentAt: Date.now() - 70 * 3600e3,
  },
  {
    id: 2,
    title: 'Brahmaputra floods displace thousands in Assam',
    type: 'flood',
    country: 'India',
    location: 'Dibrugarh, Assam',
    event_date: '2026-12-02',
    summary:
      'Heavy rain pushed the Brahmaputra over its banks in Dibrugarh. More than 20,000 people have moved to relief camps. No deaths are confirmed.',
    sources: [
      { domain: 'thehindu.com', title: 'The Hindu' },
      { domain: 'ndtv.com', title: 'NDTV' },
    ],
    verification: {
      confidence: 0.8,
      reasoning: 'Two outlets report same event.',
    },
    urgency: { level: 'moderate' },
    status: 'sent',
    sentAt: Date.now() - 68 * 3600e3,
  },
]
