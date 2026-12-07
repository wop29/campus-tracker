// Lists behind the searchable dropdowns in onboarding and Settings: countries, cities and schools.
// Every dropdown also accepts what the student types, so a missing school or city never blocks anyone.

export type Choice = { value: string; label: string; keywords?: string };

/** Lowercase, no accents, single spaces: "Universitas  Gadjah Mada" and "universitas gadjah mada" match. */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Filters choices for a typed query. Every word of the query must appear in the label or keywords. Labels that start
 * with the query come first, then the rest in list order. An empty query returns the list as it is.
 */
export function filterChoices(choices: readonly Choice[], query: string, limit = 60): Choice[] {
  const q = normalize(query);
  if (!q) return choices.slice(0, limit);
  const words = q.split(' ');
  const hits = choices.filter((c) => {
    const hay = normalize(`${c.label} ${c.keywords ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
  const starts = (c: Choice) => normalize(c.label).startsWith(q) || normalize(c.keywords ?? '').split(' ').includes(q);
  return [...hits.filter(starts), ...hits.filter((c) => !starts(c))].slice(0, limit);
}

// Region codes that are not countries (EU, UN, pseudo regions) are left out.
const NOT_COUNTRIES = new Set(['EU', 'EZ', 'UN', 'QO', 'ZZ', 'XA', 'XB', 'AC', 'CP', 'DG', 'EA', 'IC', 'TA', 'CQ']);
const FIRST_COUNTRIES = ['Indonesia', 'Singapore', 'Malaysia', 'United States', 'United Kingdom', 'Australia'];

let countryCache: string[] | null = null;
/** Every country name the browser knows, in English, with the most common ones for our students first. */
export function countryNames(): string[] {
  if (countryCache) return countryCache;
  const names = new Set<string>();
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      if (NOT_COUNTRIES.has(code)) continue;
      const name = dn.of(code);
      if (name && name !== code) names.add(name);
    }
  } catch { /* very old browser: the first countries below still work, and typing is allowed */ }
  const rest = [...names].filter((n) => !FIRST_COUNTRIES.includes(n)).sort((x, y) => x.localeCompare(y));
  countryCache = [...FIRST_COUNTRIES, ...rest];
  return countryCache;
}

const CITIES: Record<string, string[]> = {
  Indonesia: [
    'Jakarta', 'Bandung', 'Surabaya', 'Yogyakarta', 'Medan', 'Semarang', 'Makassar', 'Denpasar', 'Bogor', 'Depok', 'Tangerang', 'Tangerang Selatan',
    'Bekasi', 'Malang', 'Solo (Surakarta)', 'Palembang', 'Pekanbaru', 'Padang', 'Batam', 'Balikpapan', 'Samarinda', 'Banjarmasin', 'Pontianak',
    'Manado', 'Bandar Lampung', 'Jambi', 'Bengkulu', 'Banda Aceh', 'Mataram', 'Kupang', 'Jayapura', 'Ambon', 'Kendari', 'Palu', 'Gorontalo',
    'Mamuju', 'Ternate', 'Sorong', 'Manokwari', 'Pangkal Pinang', 'Tanjung Pinang', 'Serang', 'Cilegon', 'Cirebon', 'Tasikmalaya', 'Sukabumi',
    'Cimahi', 'Purwokerto', 'Tegal', 'Pekalongan', 'Magelang', 'Salatiga', 'Kudus', 'Madiun', 'Kediri', 'Jember', 'Banyuwangi', 'Probolinggo',
    'Pasuruan', 'Sidoarjo', 'Gresik', 'Mojokerto', 'Blitar', 'Karawang', 'Purwakarta', 'Garut', 'Sumedang', 'Tarakan', 'Palangka Raya',
    'Pematangsiantar', 'Binjai', 'Lhokseumawe', 'Bukittinggi', 'Dumai', 'Singaraja', 'Bima', 'Parepare', 'Palopo', 'Bitung',
  ],
  Singapore: ['Singapore'],
  Malaysia: ['Kuala Lumpur', 'Petaling Jaya', 'Shah Alam', 'Subang Jaya', 'Putrajaya', 'Cyberjaya', 'Johor Bahru', 'Penang (George Town)', 'Ipoh', 'Melaka', 'Kota Kinabalu', 'Kuching'],
  'United States': ['New York', 'Boston', 'San Francisco', 'Los Angeles', 'Seattle', 'Chicago', 'Washington, D.C.', 'Philadelphia', 'Austin', 'Houston', 'Dallas', 'Atlanta', 'Miami', 'Denver', 'San Diego', 'San Jose', 'Pittsburgh', 'Ann Arbor', 'Ithaca', 'Berkeley', 'Palo Alto'],
  'United Kingdom': ['London', 'Manchester', 'Birmingham', 'Edinburgh', 'Glasgow', 'Leeds', 'Bristol', 'Oxford', 'Cambridge', 'Nottingham', 'Sheffield', 'Newcastle', 'Liverpool', 'Coventry', 'Southampton'],
  Australia: ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide', 'Canberra', 'Gold Coast', 'Hobart', 'Darwin'],
  Canada: ['Toronto', 'Vancouver', 'Montreal', 'Ottawa', 'Calgary', 'Edmonton', 'Waterloo', 'Kingston', 'Halifax', 'Winnipeg'],
  'Hong Kong': ['Hong Kong'],
  Japan: ['Tokyo', 'Osaka', 'Kyoto', 'Nagoya', 'Fukuoka', 'Sapporo', 'Yokohama', 'Sendai'],
  'South Korea': ['Seoul', 'Busan', 'Incheon', 'Daejeon', 'Daegu'],
  Netherlands: ['Amsterdam', 'Rotterdam', 'The Hague', 'Utrecht', 'Delft', 'Leiden', 'Groningen', 'Eindhoven', 'Wageningen'],
  Germany: ['Berlin', 'Munich', 'Hamburg', 'Frankfurt', 'Cologne', 'Stuttgart', 'Aachen', 'Heidelberg'],
  China: ['Beijing', 'Shanghai', 'Shenzhen', 'Guangzhou', 'Hangzhou', 'Nanjing', 'Wuhan'],
  'United Arab Emirates': ['Dubai', 'Abu Dhabi', 'Sharjah'],
  'Saudi Arabia': ['Riyadh', 'Jeddah', 'Mecca', 'Medina', 'Dammam'],
  Qatar: ['Doha'],
  Thailand: ['Bangkok', 'Chiang Mai', 'Phuket'],
  Philippines: ['Manila', 'Quezon City', 'Makati', 'Cebu City', 'Davao City'],
  Vietnam: ['Hanoi', 'Ho Chi Minh City', 'Da Nang'],
  'New Zealand': ['Auckland', 'Wellington', 'Christchurch'],
  Taiwan: ['Taipei', 'Hsinchu', 'Taichung', 'Kaohsiung'],
  France: ['Paris', 'Lyon', 'Toulouse', 'Marseille', 'Lille'],
};

/** Cities we list for a country. Empty when we have none: the student types their city instead. */
export function citiesFor(country: string | undefined): string[] {
  return country ? CITIES[country] ?? [] : [];
}

/** Old free-text answers like "Jakarta, Indonesia" become { city: 'Jakarta', country: 'Indonesia' }. */
export function splitLegacyCity(city: string | undefined, country: string | undefined): { city?: string; country?: string } {
  if (country || !city) return { city, country };
  const m = city.match(/^(.*),\s*([^,]+)$/);
  if (m && countryNames().includes(m[2].trim())) return { city: m[1].trim() || undefined, country: m[2].trim() };
  if (countryNames().includes(city.trim())) return { country: city.trim() };
  return { city };
}

const u = (label: string, keywords = ''): Choice => ({ value: label, label, keywords });

/** Indonesian universities a grad applicant most likely studied at. Short names are search words: "ITB" finds it. */
export const INDONESIAN_UNIVERSITIES: Choice[] = [
  u('Universitas Indonesia', 'UI Depok Jakarta'), u('Institut Teknologi Bandung', 'ITB'), u('Universitas Gadjah Mada', 'UGM Yogyakarta Jogja'),
  u('Institut Pertanian Bogor (IPB University)', 'IPB'), u('Institut Teknologi Sepuluh Nopember', 'ITS Surabaya'), u('Universitas Airlangga', 'Unair UNAIR Surabaya'),
  u('Universitas Padjadjaran', 'Unpad UNPAD Bandung Jatinangor'), u('Universitas Diponegoro', 'Undip UNDIP Semarang'), u('Universitas Brawijaya', 'UB Malang'),
  u('Universitas Hasanuddin', 'Unhas UNHAS Makassar'), u('Universitas Sebelas Maret', 'UNS Solo Surakarta'), u('Universitas Sumatera Utara', 'USU Medan'),
  u('Universitas Andalas', 'Unand Padang'), u('Universitas Udayana', 'Unud Bali Denpasar'), u('Universitas Pendidikan Indonesia', 'UPI Bandung'),
  u('Universitas Negeri Yogyakarta', 'UNY'), u('Universitas Negeri Jakarta', 'UNJ'), u('Universitas Negeri Malang', 'UM'), u('Universitas Negeri Surabaya', 'Unesa'),
  u('Universitas Negeri Semarang', 'Unnes'), u('Universitas Jenderal Soedirman', 'Unsoed Purwokerto'), u('Universitas Sriwijaya', 'Unsri Palembang'),
  u('Universitas Syiah Kuala', 'USK Unsyiah Banda Aceh'), u('Universitas Lampung', 'Unila'), u('Universitas Riau', 'Unri Pekanbaru'), u('Universitas Jember', 'Unej'),
  u('Universitas Mulawarman', 'Unmul Samarinda'), u('Universitas Lambung Mangkurat', 'ULM Banjarmasin'), u('Universitas Tanjungpura', 'Untan Pontianak'),
  u('Universitas Sam Ratulangi', 'Unsrat Manado'), u('Universitas Mataram', 'Unram'), u('Universitas Nusa Cendana', 'Undana Kupang'), u('Universitas Cenderawasih', 'Uncen Jayapura'),
  u('Universitas Pattimura', 'Unpatti Ambon'), u('Universitas Jambi', 'Unja'), u('Universitas Bengkulu', 'Unib'), u('Universitas Sultan Ageng Tirtayasa', 'Untirta Serang'),
  u('Universitas Pembangunan Nasional Veteran Jakarta', 'UPN'), u('Universitas Pembangunan Nasional Veteran Yogyakarta', 'UPN'), u('Universitas Pembangunan Nasional Veteran Jawa Timur', 'UPN'),
  u('Institut Teknologi Sumatera', 'Itera Lampung'), u('Institut Teknologi Kalimantan', 'ITK Balikpapan'), u('Universitas Terbuka', 'UT'),
  u('Politeknik Negeri Jakarta', 'PNJ'), u('Politeknik Negeri Bandung', 'Polban'), u('Politeknik Keuangan Negara STAN', 'PKN STAN'), u('Sekolah Tinggi Ilmu Statistik (Politeknik Statistika STIS)', 'STIS'),
  u('Institut Pemerintahan Dalam Negeri', 'IPDN'), u('UIN Syarif Hidayatullah Jakarta', 'UIN Ciputat'), u('UIN Sunan Kalijaga Yogyakarta', 'UIN'), u('UIN Sunan Gunung Djati Bandung', 'UIN'),
  u('UIN Sunan Ampel Surabaya', 'UIN'), u('UIN Maulana Malik Ibrahim Malang', 'UIN'), u('UIN Walisongo Semarang', 'UIN'), u('UIN Alauddin Makassar', 'UIN'),
  u('Universitas Bina Nusantara', 'BINUS Binus Jakarta'), u('Universitas Prasetiya Mulya', 'Prasmul Prasetiya'), u('Universitas Pelita Harapan', 'UPH Karawaci'),
  u('Universitas Katolik Parahyangan', 'Unpar UNPAR Bandung'), u('Universitas Atma Jaya Jakarta', 'Unika Atma Jaya'), u('Universitas Atma Jaya Yogyakarta', 'UAJY'),
  u('Universitas Kristen Petra', 'Petra Surabaya'), u('Universitas Trisakti', 'Usakti'), u('Universitas Tarumanagara', 'Untar'), u('Universitas Telkom', 'Tel-U Telkom University Bandung'),
  u('Universitas Islam Indonesia', 'UII Yogyakarta'), u('Universitas Muhammadiyah Yogyakarta', 'UMY'), u('Universitas Muhammadiyah Malang', 'UMM'), u('Universitas Muhammadiyah Surakarta', 'UMS'),
  u('Universitas Paramadina', 'Paramadina'), u('Universitas Multimedia Nusantara', 'UMN'), u('Universitas Ciputra', 'UC Surabaya'), u('Universitas Kristen Satya Wacana', 'UKSW Salatiga'),
  u('Universitas Kristen Maranatha', 'Maranatha Bandung'), u('Universitas Surabaya', 'Ubaya'), u('Universitas Sanata Dharma', 'USD Yogyakarta'), u('Universitas Pancasila', 'UP'),
  u('Universitas Mercu Buana', 'UMB'), u('Universitas Gunadarma', 'Gunadarma'), u('Universitas Esa Unggul', 'Esa Unggul'), u('Universitas Islam Bandung', 'Unisba'),
  u('Universitas Pasundan', 'Unpas'), u('Universitas Al Azhar Indonesia', 'UAI'), u('President University', 'Presuniv Cikarang'), u('Swiss German University', 'SGU'),
  u('Institut Teknologi Harapan Bangsa', 'ITHB'), u('Universitas Kristen Indonesia', 'UKI'), u('Universitas Widya Mandala Surabaya', 'UKWMS'), u('Universitas Ahmad Dahlan', 'UAD'),
  u('Universitas Islam Negeri Ar-Raniry Banda Aceh', 'UIN'), u('Monash University Indonesia', 'Monash BSD'), u('Universitas Pertamina', 'UPER'), u('Institut Teknologi Del', 'IT Del'),
];

/** Well-known Indonesian high schools, as a start. Most students will type their own school, which is fine. */
export const INDONESIAN_HIGH_SCHOOLS: Choice[] = [
  u('SMAN 8 Jakarta'), u('SMAN 3 Jakarta'), u('SMAN 68 Jakarta'), u('SMAN 28 Jakarta'), u('SMAN 3 Bandung'), u('SMAN 5 Bandung'), u('SMAN 2 Bandung'),
  u('SMAN 1 Yogyakarta', 'Teladan'), u('SMAN 3 Yogyakarta', 'Padmanaba'), u('SMAN 5 Surabaya'), u('SMAN 1 Denpasar'), u('SMAN 3 Semarang'), u('SMAN 1 Medan'),
  u('SMA Taruna Nusantara', 'Magelang'), u('SMA Pradita Dirgantara', 'Boyolali'), u('MAN Insan Cendekia Serpong', 'MAN IC'), u('SMA Kolese Kanisius', 'Jakarta'),
  u('SMA Kolese Gonzaga', 'Jakarta'), u('SMA Santa Ursula Jakarta'), u('SMA Kolese De Britto', 'Yogyakarta'), u('SMAK 1 BPK Penabur Jakarta'),
  u('SMA Labschool Kebayoran', 'Jakarta'), u('SMA Al-Azhar 1 Jakarta'), u('Sekolah Pelita Harapan', 'SPH'), u('BINUS School Simprug', 'Jakarta'),
  u('Jakarta Intercultural School', 'JIS'), u('SMA Negeri 1 Bogor'), u('SMA Negeri 1 Malang'), u('SMA Negeri 1 Makassar'), u('SMA Negeri 2 Palembang'),
];
