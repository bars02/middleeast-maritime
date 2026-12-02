export const SCENARIO_ID = "cyberlab-demo";
export const SCENARIO_TITLE = "SilkRoute Maritime · بوابة التجارة والملاحة";
export const VULNERABILITY_ID = "SQLI-001";
export const REMEDIATION_PACKAGE_ID = "cyberlab-sqli-fix";
export const REMEDIATION_PACKAGE_FORMAT = "cyberlab-remediation-package";
export const REMEDIATION_PACKAGE_VERSION = "1.0";
export const REMEDIATION_TYPE = "parameterized-query";
export const REMEDIATION_FILENAME = "cyberlab-sqli-fix.cyberfix.json";

export const MAX_REMEDIATION_FILE_BYTES = 16 * 1024; // 16 KB strict cap
export const POLLING_FALLBACK_INTERVAL_MS = 7000;

// Synthetic lab accounts only (zero real personal emails)
export const SYNTHETIC_DEMO_USERS = [
  {
    username: "director@silkroute-lab.demo",
    password: "SilkRoute2026!",
    role: "مدير عمليات الملاحة (حساب مختبر)",
  },
  {
    username: "student_demo",
    password: "CyberLab2026!",
    role: "مسؤول عمليات الملاحة (حساب تجريبي)",
  },
] as const;

export const CONTROLLED_SQLI_PROBES = [
  "' OR '1'='1' --",
  "' OR '1'='1'--",
  "' or '1'='1' --",
  "' OR 1=1 --",
  "' OR 1=1--",
  "' or 1=1 --",
  "admin' --",
  "admin'--",
  "' OR '1'='1",
] as const;

export interface TradeCorridor {
  id: string;
  originPort: string;
  destinationPort: string;
  durationDays: string;
  vesselFrequency: string;
  reliability: number;
  containerRateUsd: string;
  status: string;
}

export const MARITIME_CORRIDORS: TradeCorridor[] = [
  {
    id: "COR-01",
    originPort: "ميناء شنغهاي (Shanghai, China)",
    destinationPort: "ميناء جبل علي (Jebel Ali, UAE)",
    durationDays: "14 يوم",
    vesselFrequency: "رحلة كل 48 ساعة",
    reliability: 98,
    containerRateUsd: "$1,450 / TEU",
    status: "خط سريع نشط",
  },
  {
    id: "COR-02",
    originPort: "ميناء نينغبو-تشوشان (Ningbo, China)",
    destinationPort: "ميناء أم قصر (Umm Qasr, Iraq)",
    durationDays: "18 يوم",
    vesselFrequency: "3 رحلات أسبوعياً",
    reliability: 95,
    containerRateUsd: "$1,720 / TEU",
    status: "شحن مباشر للخليج",
  },
  {
    id: "COR-03",
    originPort: "ميناء شينزن (Shenzhen, China)",
    destinationPort: "ميناء الملك عبدالعزيز (Dammam, KSA)",
    durationDays: "16 يوم",
    vesselFrequency: "4 رحلات أسبوعياً",
    reliability: 97,
    containerRateUsd: "$1,580 / TEU",
    status: "خط صناعي منتظم",
  },
  {
    id: "COR-04",
    originPort: "ميناء غوانغتشو (Guangzhou, China)",
    destinationPort: "ميناء جدة الإسلامي (Jeddah, KSA)",
    durationDays: "15 يوم",
    vesselFrequency: "رحلة يومياً",
    reliability: 96,
    containerRateUsd: "$1,490 / TEU",
    status: "ممر البحر الأحمر",
  },
];

export const STORE_PACKAGES = [
  {
    id: "PKG-20FT",
    title: "حاوية قياسية 20 قدم (Standard 20ft FCL)",
    route: "شنغهاي / شينزن ← موانئ الخليج العربي",
    transit: "14 – 16 يوم توصيل بحري",
    price: "$1,450",
    capacity: "حمل حتى 28 طن · تتبع GPS مباشر",
    badge: "الأكثر طلباً",
  },
  {
    id: "PKG-40HC",
    title: "حاوية عالية السعة 40 قدم (40ft High-Cube)",
    route: "نينغبو / غوانغتشو ← أم قصر / جبل علي / الدمام",
    transit: "15 – 18 يوم توصيل بحري",
    price: "$2,680",
    capacity: "حمل حتى 68 متر مكعب · تخليص جمركي سريع",
    badge: "للتجارة بالجملة",
  },
  {
    id: "PKG-REEFER",
    title: "حاوية مبردة ذكية (Smart Cold-Chain Reefer)",
    route: "موانئ الصين ← الشرق الأوسط",
    transit: "14 يوم (مسار أولوية)",
    price: "$3,400",
    capacity: "تحكم حراري -25°C إلى +25°C · مراقبة لحظية",
    badge: "شحن حساس",
  },
] as const;

export const ADMIN_SHIPMENTS = [
  {
    code: "SR-CN-9041",
    vessel: "MV Silk Horizon",
    from: "Shanghai (CN)",
    to: "Umm Qasr (IQ)",
    etaDays: "18 يوم (متبقي 4 أيام)",
    containers: "420 TEU",
    cargo: "معدات صناعية وإلكترونيات",
    status: "في بحر العرب",
  },
  {
    code: "SR-CN-9042",
    vessel: "MV Pearl Gulf",
    from: "Shenzhen (CN)",
    to: "Jebel Ali (AE)",
    etaDays: "14 يوم (وصلت الميناء)",
    containers: "610 TEU",
    cargo: "أنظمة طاقة شمسية وقطع غيار",
    status: "قيد التفريغ الجمركي",
  },
  {
    code: "SR-CN-9043",
    vessel: "MV Orient Star",
    from: "Ningbo (CN)",
    to: "Dammam (SA)",
    etaDays: "16 يوم (متبقي 7 أيام)",
    containers: "380 TEU",
    cargo: "بضائع تجارية ومنسوجات",
    status: "عبر مضيق ملقا",
  },
  {
    code: "SR-CN-9044",
    vessel: "MV RedSea Express",
    from: "Guangzhou (CN)",
    to: "Jeddah (SA)",
    etaDays: "15 يوم (متبقي يومان)",
    containers: "510 TEU",
    cargo: "مستلزمات طبية وتجارية",
    status: "اقتراب من الميناء",
  },
] as const;

// Strictly synthetic demo directory (no real personal emails)
export const INTERNAL_DIRECTORY_NODES = [
  {
    email: "director@silkroute-lab.demo",
    role: "المدير التنفيذي للمنصة الملاحية (Root Admin)",
    serverIp: "10.24.88.14",
    location: "Gulf Core DB · الخادم الرئيسي",
    accessLevel: "FULL_ADMIN_WRITE",
  },
  {
    email: "ops-control@silkroute-lab.demo",
    role: "غرفة عمليات خطوط الصين – الشرق الأوسط",
    serverIp: "172.16.40.21",
    location: "بوابة شنغهاي – جبل علي الملاحية",
    accessLevel: "VESSEL_TELEMETRY",
  },
  {
    email: "customs-api@silkroute-lab.demo",
    role: "بوابة التخليص الجمركي والموانئ",
    serverIp: "192.168.12.9",
    location: "محطة أم قصر والدمام البحرية",
    accessLevel: "MANIFEST_READ_WRITE",
  },
] as const;
