// 10X Growth OS (port từ plugin Obsidian "10X Tony Business Growth OS" — WHO 10X Engine).
// Dữ liệu sống trong vault Obsidian: mỗi bản ghi là một tệp .md, khối ```kwho-data ở cuối là nguồn chuẩn.
// Định dạng tệp, mã (10X-CUS-000001…), thư mục và giá trị mặc định giữ y hệt plugin để hai bên đọc/ghi chung.
// Phần GROWTH_REGISTRY sinh từ bundle plugin — sửa giá trị mặc định thì sửa cả hai bên.

/** Lược đồ hiện tại (plugin v0.1.0 dùng 1). Bản ghi lớn hơn → chỉ đọc. */
export const GROWTH_SCHEMA_VERSION = 1;
export const GROWTH_TAG = '10x-tony-growth-os';
export const GROWTH_APP_NAME = '10X Tony Business Growth OS';

export const GROWTH_KINDS = [
  'researchProfile', 'huntSource', 'customer', 'contract', 'surveyTemplate', 'surveyResponse', 'interview', 'evidence',
  'criteriaSet', 'rankingRun', 'feature', 'who', 'experiment', 'campaign', 'message', 'content', 'channel', 'lead',
  'consultation', 'offer', 'metricSnapshot', 'meta',
] as const;
export type GrowthKind = (typeof GROWTH_KINDS)[number];

export function isGrowthKind(v: unknown): v is GrowthKind {
  return typeof v === 'string' && (GROWTH_KINDS as readonly string[]).includes(v);
}

/** Trường chung của mọi bản ghi. */
export interface GrowthBase {
  id: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  /** Tăng 1 mỗi lần lưu; dùng để phát hiện sửa chồng (plugin và app cùng ghi). */
  revision: number;
  isDemo: boolean;
  origin: string;
  /** Xoá mềm: ISO time; null = đang dùng. */
  deletedAt: string | null;
}

// Trường riêng từng loại để lỏng (giống plugin): màn hình tự biết trường của loại mình.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GrowthFields = Record<string, any>;
export type GrowthRecord<T extends GrowthFields = GrowthFields> = GrowthBase & T;

export interface GrowthKindDef {
  kind: GrowthKind;
  label: string;
  /** Thư mục con dưới gốc dữ liệu. */
  folder: string;
  prefix: string;
  defaults: () => GrowthFields;
  title: (r: GrowthRecord) => string;
}

/** 8 tiêu chí chọn WHO 10X New Rich (Bước 0). */
export const MR_SCORE_CRITERIA = [
  { key: 'pain', field: 'score_pain', label: 'Đau đớn – cấp bách', question: 'Nỗi đau của họ có đủ lớn và cấp bách để họ sẵn sàng chi tiền không?' },
  { key: 'pay', field: 'score_pay', label: 'Mức độ chi trả', question: 'Họ có đủ khả năng tài chính để chi trả cho giải pháp của bạn không?' },
  { key: 'growth', field: 'score_growth', label: 'Mức độ tăng trưởng', question: 'Phân khúc này có đang tăng trưởng mạnh trong thời gian sắp tới không?' },
  { key: 'energy', field: 'score_energy', label: 'Trường năng lượng', question: 'Bạn có thấy vui, hợp năng lượng, muốn đồng hành lâu dài với họ không? Họ có dễ phục vụ không, hay gây áp lực mất thời gian, công sức?' },
  { key: 'compete', field: 'score_compete', label: 'Mức độ cạnh tranh', question: 'Mức độ cạnh tranh có thấp không, hoặc đã có “big player” độc quyền trong phân khúc này chưa?', note: 'Chấm ngược chiều: 10 = Ít cạnh tranh, mình dễ thắng · 0 = Cạnh tranh gắt, đã có người độc quyền.' },
  { key: 'reach', field: 'score_reach', label: 'Mức độ tiếp cận', question: 'Có dễ nhắm, dễ tiếp cận họ qua online, cộng đồng, quảng cáo, truyền thông không?' },
  { key: 'ltv', field: 'score_ltv', label: 'Lifetime value', question: 'Giá trị trọn đời của họ có cao không?' },
  { key: 'value', field: 'score_value', label: 'Giải pháp giá trị', question: 'Giải pháp giá trị của bạn có thật sự giúp họ một cách hiệu quả toàn diện và triệt để không?' },
] as const;

export const MR_CRITERIA_DEFAULT = {
  version: 1,
  weights: { pain: 1, pay: 1, growth: 1, energy: 1, compete: 1, reach: 1, ltv: 1, value: 1 } as Record<string, number>,
  thresholdA: 64,
  thresholdB: 48,
  at: '',
  note: 'Bản đầu — 8 tiêu chí ngang nhau, A từ 64, B 48–63, C dưới 48.',
};

export const MR_BRIEF_DEFAULT = { portrait: '', signals: [] as string[], queries: '', target: 100, deadline: '' };

/** Mẫu đơn đăng ký tư vấn Zoom 1-1 mặc định (meta.mrIntakeForms[0]). */
export const MR_INTAKE_FORM_DEFAULT: GrowthFields = {
  "version": 1,
  "title": "Đăng ký tư vấn tăng trưởng Zoom 1-1 miễn phí",
  "at": "",
  "note": "Bản mặc định — chỉnh lại cho khớp form Jotform.",
  "questions": [
    {
      "id": "ho-ten",
      "text": "Họ và tên",
      "type": "text",
      "required": true,
      "mapTo": "displayName"
    },
    {
      "id": "sdt",
      "text": "Số điện thoại / Zalo",
      "type": "phone",
      "required": true,
      "mapTo": "phone"
    },
    {
      "id": "email",
      "text": "Email",
      "type": "email",
      "mapTo": "email"
    },
    {
      "id": "nam-sinh",
      "text": "Năm sinh",
      "type": "number",
      "mapTo": "birthYear"
    },
    {
      "id": "noi-song",
      "text": "Nơi anh/chị đang sống",
      "type": "text",
      "mapTo": "residence"
    },
    {
      "id": "nghe",
      "text": "Nghề nghiệp / lĩnh vực kinh doanh",
      "type": "text",
      "mapTo": "fields"
    },
    {
      "id": "vi-tri-dat",
      "text": "Địa điểm doanh nghiệp (trụ sở / chi nhánh chính)",
      "type": "text",
      "required": true,
      "mapTo": "nextPlace"
    },
    {
      "id": "dien-tich",
      "text": "Doanh thu năm (tỷ đồng)",
      "type": "number",
      "mapTo": "kh.landArea"
    },
    {
      "id": "ngang",
      "text": "Số nhân sự (người)",
      "type": "number",
      "mapTo": "kh.landWidth"
    },
    {
      "id": "sau",
      "text": "Doanh thu bình quân / nhân sự (tỷ)",
      "type": "number",
      "mapTo": "kh.landDepth"
    },
    {
      "id": "tinh-trang-dat",
      "text": "Tình trạng quy trình & dữ liệu",
      "type": "single",
      "options": [
        "Đã có quy trình, dữ liệu rõ ràng",
        "Có quy trình nhưng còn rời rạc",
        "Đang chuẩn hoá quy trình",
        "Chưa có quy trình, dữ liệu"
      ],
      "mapTo": "kh.landStatus"
    },
    {
      "id": "loai-cong-trinh",
      "text": "Loại hình doanh nghiệp",
      "type": "multi",
      "options": [
        "Doanh nghiệp nhỏ (SME)",
        "Doanh nghiệp vừa nhiều chi nhánh",
        "Tập đoàn nhiều công ty con",
        "Cửa hàng / chuỗi cửa hàng",
        "Hộ kinh doanh gia đình",
        "Doanh nghiệp gia đình chuyển giao thế hệ",
        "Làng nghề, nghề truyền thống",
        "Dịch vụ tang lễ, tâm linh",
        "Tái cấu trúc doanh nghiệp cũ",
        "Nhà nghỉ, homestay nhỏ",
        "Villa cho thuê",
        "Dịch vụ lữ hành, tour",
        "Homestay",
        "Farmstay",
        "Glamping, bungalow",
        "Resort, khu nghỉ dưỡng",
        "Khách sạn",
        "Căn hộ dịch vụ cho thuê",
        "Chung cư mini cho thuê",
        "Nhà trọ, ký túc xá",
        "Văn phòng cho thuê, coworking",
        "Công ty dịch vụ B2B",
        "Bán lẻ, phân phối",
        "Nhà hàng, quán cà phê",
        "Showroom, cửa hàng",
        "Sản xuất, nhà xưởng",
        "Bất động sản, môi giới",
        "Xây dựng, vật liệu, nội thất",
        "Tài chính, bảo hiểm",
        "Spa, thẩm mỹ, chăm sóc sức khoẻ",
        "Trường học, mầm non",
        "Phòng khám, nha khoa",
        "Trung tâm đào tạo, ngoại ngữ"
      ],
      "mapTo": "nextProjectTypes"
    },
    {
      "id": "so-tang",
      "text": "Số phòng ban",
      "type": "number",
      "mapTo": "kh.numberOfFloors"
    },
    {
      "id": "phong-ngu",
      "text": "Số quy trình muốn tự động hoá",
      "type": "number",
      "mapTo": "kh.numberOfBedrooms"
    },
    {
      "id": "nguoi-o",
      "text": "Ai sẽ dùng hệ thống",
      "type": "multi",
      "options": [
        "Chủ doanh nghiệp",
        "Đội marketing",
        "Quản lý cấp trung",
        "Đội bán hàng",
        "Toàn công ty",
        "Nhân sự lớn tuổi, ngại công nghệ",
        "Cộng tác viên, đại lý"
      ],
      "mapTo": "kh.intendedUsers"
    },
    {
      "id": "ngan-sach",
      "text": "Ngân sách đầu tư công nghệ – AI dự kiến",
      "type": "single",
      "options": [
        "Dưới 100 triệu",
        "100–300 triệu",
        "300–500 triệu",
        "500 triệu–1 tỷ",
        "Trên 1 tỷ",
        "Chưa xác định"
      ]
    },
    {
      "id": "thoi-diem",
      "text": "Thời điểm dự kiến bắt đầu triển khai",
      "type": "single",
      "options": [
        "Dưới 3 tháng",
        "3–6 tháng",
        "6–12 tháng",
        "Trên 12 tháng",
        "Chưa xác định"
      ],
      "mapTo": "nextTimeline"
    },
    {
      "id": "tran-tro",
      "text": "Điều anh/chị trăn trở nhất khi phát triển doanh nghiệp",
      "type": "longtext",
      "mapTo": "fears"
    },
    {
      "id": "biet-qua",
      "text": "Anh/chị biết Tony Hoang qua đâu",
      "type": "single",
      "options": [
        "Facebook",
        "TikTok",
        "YouTube",
        "Google",
        "Người quen giới thiệu",
        "Khác"
      ],
      "mapTo": "kh.acquisitionSource"
    },
    {
      "id": "dong-y",
      "text": "Đồng ý để Tony Hoang lưu thông tin và liên hệ tư vấn",
      "type": "consent",
      "required": true,
      "mapTo": "phoneConsent"
    }
  ]
};

export const GROWTH_REGISTRY: Record<GrowthKind, GrowthKindDef> = {
  researchProfile:{kind:"researchProfile",label:"Hồ sơ Market Research",folder:"Market Research",prefix:"10X-MR",defaults:()=>({entrySource:"",intakeStatus:"",phone:"",email:"",phoneConsent:false,campaignId:"",channelId:"",formSubmissions:[],zoomSessions:[],displayName:"",anonymousName:"",portraits:[],birthYear:null,ageEstimated:false,residence:"",hometown:"",family:"",sourceId:"",foundDate:"",researcher:"",profileLink:"",whyNoticed:"",quickShots:[],fields:"",businessModels:"",staffCount:null,revenue:null,revenueSource:"",storySummary:"",milestones:[],storyLinks:[],lifeValues:"",storyShots:[],socials:[],socialCheckedAt:"",houses:[],motivations:"",fears:"",selectionCriteria:"",decisionMaker:"",quotes:[],contents:[],needs:[],currentHome:"",currentIssues:"",landTerrain:"",streetAccess:"",gardenWishes:"",groundFloorUse:"",vendorContact:"",vendorNames:"",designDoubts:"",designDoubtDetail:"",planStatus:"",planIdea:"",planSketches:[],planSketchLinks:"",planOpenness:"",floor1Rooms:"",floor2Rooms:"",floor3Rooms:"",scenarioGathering:"",scenarioEvening:"",scenarioCooking:"",scenarioGuests:"",scenarioElders:"",scenarioWeather:"",scenarioAway:"",scenarioAvoid:"",scenarioFuture:"",scenarioWorkFromHome:"",scenarioBusiness:"",scenarioOther:"",siteShotsLink:"",siteShots:[],styleRefShots:[],dreamMorning:"",mustHaves:"",stylePrefs:"",styleRefs:"",wishSpaces:"",successMeasure:"",progressSoFar:"",plannedPath:"",pastVendors:"",obstacles:"",obstacleDetail:"",obstacleImpact:"",badExperience:"",budgetRange:"",budgetReady:"",designMindset:"",urgency:"",coDeciderZoom:"",readinessScore:null,questionsForArchitect:"",commitment:"",nextProjectTypes:"",nextProjectNote:"",nextTimeline:"",nextPlace:"",nextBudget:null,nextBudgetSource:"",signals:[],score_pain:null,score_pay:null,score_growth:null,score_energy:null,score_compete:null,score_reach:null,score_ltv:null,score_value:null,scoreNotes:{},criteriaVersion:1,potentialStars:null,featureObs:{},fitCustomer:false,fitCustomerNote:"",fitPartner:false,fitPartnerNote:"",fitAffiliate:false,fitAffiliateNote:"",status:"moi-them",dropReason:"",nextContactDate:"",owner:"",contacts:[],convertedAs:"",convertedLeadId:"",convertedCustomerId:"",convertedAt:"",scoreAtConversion:null,rankAtConversion:"",notes:""}),title:(e: GrowthRecord)=>e.anonymousName||e.displayName||e.id},
  huntSource:{kind:"huntSource",label:"Nguồn săn",folder:"Market Research/Sources",prefix:"10X-MRS",defaults:()=>({name:"",channel:"",url:"",note:"",active:true}),title:(e: GrowthRecord)=>e.name||e.id},
  customer:{kind:"customer",label:"Khách hàng",folder:"Customers",prefix:"10X-CUS",defaults:()=>({fullName:"",anonymousName:"",phone:"",phoneConsent:false,ownerPhotos:[],birthYear:null,ageRange:"",occupation:"",residenceArea:"",landLocation:"",landWidth:null,landDepth:null,landArea:null,landShape:"",landDirection:"",sitePhotos:[],landStatus:"",projectType:"",serviceLine:"nha-vuon-1-2-tang",numberOfFloors:null,numberOfBedrooms:null,householdMembers:null,intendedUsers:"",constructionTimeline:"",constructionBudget:null,decisionRole:"",designProblem:"",acquisitionSource:"",initialContactDate:"",contractStatus:"",contractScans:[],surveyStatus:"chua-bat-dau",interviewStatus:"chua-bat-dau",assignedStaff:"",notes:"",sourceLeadId:"",sourceResearchId:""}),title:(e: GrowthRecord)=>e.anonymousName||e.fullName||e.id},
  contract:{kind:"contract",label:"Hợp đồng tư vấn",folder:"Contracts",prefix:"10X-CON",defaults:()=>({customerId:"",contractDate:"",serviceType:"",signedDesignFee:null,discounts:null,refunds:null,contractStatus:"nhap",recognizedRevenue:null,amountDue:null,amountCollected:null,installments:[],directDesignCost:null,additionalServiceCost:null,acquisitionCostAllocated:null,salesCostAllocated:null,deliveryStatus:"",completionDate:"",satisfactionScore:null,verifiedReferrals:null,complaints:null,latePayments:null,leadId:"",notes:""}),title:(e: GrowthRecord)=>e.id},
  surveyTemplate:{kind:"surveyTemplate",label:"Mẫu khảo sát",folder:"Surveys/Templates",prefix:"10X-SVT",defaults:()=>({name:"",serviceLine:"nha-vuon-1-2-tang",version:1,sections:[]}),title:(e: GrowthRecord)=>`${e.name} v${e.version}`},
  surveyResponse:{kind:"surveyResponse",label:"Phiếu khảo sát",folder:"Surveys",prefix:"10X-SRV",defaults:()=>({customerId:"",templateId:"",templateVersion:1,answers:{},status:"nhap",respondedAt:"",collectedBy:"",channel:""}),title:(e: GrowthRecord)=>`Phiếu ${e.id}`},
  interview:{kind:"interview",label:"Phỏng vấn",folder:"Interviews",prefix:"10X-INT",defaults:()=>({customerId:"",interviewer:"",scheduledAt:"",startedAt:"",elapsedSec:0,timerRunningSince:"",status:"chua-bat-dau",currentPart:"p1",parts:[],recordingConsent:false,summary:""}),title:(e: GrowthRecord)=>`Phỏng vấn ${e.id}`},
  evidence:{kind:"evidence",label:"Bằng chứng",folder:"Evidence",prefix:"10X-EVD",defaults:()=>({customerId:"",sourceType:"interview",sourceId:"",sourceField:"",category:"pain",content:"",author:"khach-noi-nguyen-van",verification:"chua-xac-minh",verifiedBy:"",link:"",tags:[]}),title:(e: GrowthRecord)=>String(e.content ?? "").slice(0,60)||e.id},
  criteriaSet:{kind:"criteriaSet",label:"Bộ tiêu chí",folder:"Ranking/Criteria",prefix:"10X-RCS",defaults:()=>({name:"",versionId:"",criteria:[],missingDataRule:"loai-khoi-xep-hang",revenueBasis:"recognized",locked:false,supersedes:"",note:""}),title:(e: GrowthRecord)=>`${e.name} (${e.versionId})`},
  rankingRun:{kind:"rankingRun",label:"Lượt xếp hạng",folder:"Ranking/Runs",prefix:"10X-RNK",defaults:()=>({name:"",criteriaSetId:"",criteriaVersionId:"",periodFrom:"",periodTo:"",topPercent:20,absoluteMinScore:null,tieRule:"lay-het-dong-diem",scores:[],status:"nhap",finalizedAt:"",results:[],topCount:0,eligibleCount:0,notes:""}),title:(e: GrowthRecord)=>e.name||e.id},
  feature:{kind:"feature",label:"Đặc điểm",folder:"Features",prefix:"10X-FEA",defaults:()=>({name:"",category:"hoan-canh",description:"",dataType:"boolean",possibleValues:[],positiveValue:"",numberOp:"",numberThreshold:null,identificationRule:"",evidenceSource:"",observableBeforePurchase:true,observations:[],assessments:[]}),title:(e: GrowthRecord)=>e.name||e.id},
  who:{kind:"who",label:"Giả thuyết WHO 10X",folder:"WHO Hypotheses",prefix:"10X-WHO",defaults:()=>({code:"",name:"",whoIs:"",context:"",trigger:"",urgentProblem:"",desiredOutcome:"",triedSolutions:"",financialCondition:"",decisionAuthority:"",buyingTimeline:"",whyKisato:"",top20Evidence:"",interviewEvidence:"",unverifiedAssumptions:"",approach:"",testMessage:"",validationCriteria:"",owner:"",status:"nhap",priority:"",history:[],linkedFeatureIds:[],linkedEvidenceIds:[],linkedCustomerIds:[],rankingRunId:"",version:1}),title:(e: GrowthRecord)=>`${e.code?e.code+": ":""}${e.name||e.id}`},
  experiment:{kind:"experiment",label:"Thử nghiệm kiểm chứng",folder:"WHO Hypotheses/Experiments",prefix:"10X-EXP",defaults:()=>({whoId:"",whoVersion:1,name:"",metric:"",successCriteria:"",startDate:"",endDate:"",campaignIds:[],result:"chua-co",resultEvidence:"",decision:"",notes:""}),title:(e: GrowthRecord)=>e.name||e.id},
  campaign:{kind:"campaign",label:"Chiến dịch",folder:"Campaigns",prefix:"10X-CMP",defaults:()=>({name:"",whoHypothesisId:"",whoSnapshot:null,journey:[],startDate:"",endDate:"",budget:null,status:"nhap",channelIds:[],costEntries:[],experimentId:"",notes:""}),title:(e: GrowthRecord)=>e.name||e.id},
  message:{kind:"message",label:"Thông điệp",folder:"Campaigns/Messages",prefix:"10X-MSG",defaults:()=>({campaignId:"",whoHypothesisId:"",label:"",version:1,who:"",context:"",pain:"",consequence:"",mechanism:"",desiredOutcome:"",cta:"",link:"",approval:"nhap",approvedBy:"",tests:[]}),title:(e: GrowthRecord)=>e.label||e.id},
  content:{kind:"content",label:"Chủ đề nội dung",folder:"Campaigns/Content",prefix:"10X-CNT",defaults:()=>({whoHypothesisId:"",linkedCampaignId:"",order:0,pain:"",falseBelief:"",newBelief:"",topic:"",angle:"",format:"bai-viet",hook:"",bodyOutline:"",cta:"",channel:"",publishDate:"",responsiblePerson:"",status:"y-tuong",manualReach:null}),title:(e: GrowthRecord)=>e.topic||e.id},
  channel:{kind:"channel",label:"Kênh",folder:"Campaigns/Channels",prefix:"10X-CHN",defaults:()=>({name:"",reason:"",whoHypothesisId:"",customerBehavior:"",budget:null,timeframe:"",contentFocus:"",owner:"",kpi:"",result:"",decision:"",priority:1}),title:(e: GrowthRecord)=>e.name||e.id},
  lead:{kind:"lead",label:"Lead",folder:"Leads",prefix:"10X-LEAD",defaults:()=>({name:"",phone:"",email:"",area:"",campaignId:"",channelId:"",contentId:"",whoHypothesisId:"",stage:"tiep-can",stageHistory:[],score:null,scoreHistory:[],duplicateOf:"",customerId:"",owner:"",notes:"",sourceResearchId:""}),title:(e: GrowthRecord)=>e.name||e.id},
  consultation:{kind:"consultation",label:"Cuộc tư vấn",folder:"Consultations",prefix:"10X-CST",defaults:()=>({leadId:"",customerId:"",scheduledAt:"",heldAt:"",consultant:"",status:"da-hen",parts:[],diagnosis:"",nextStep:""}),title:(e: GrowthRecord)=>`Tư vấn ${e.id}`},
  offer:{kind:"offer",label:"Đề xuất tư vấn",folder:"Offers",prefix:"10X-OFR",defaults:()=>({leadId:"",customerId:"",consultationId:"",context:"",problem:"",goals:"",scope:"",method:"",phases:"",deliverables:"",acceptanceCriteria:"",timeline:"",designFee:null,paymentTerms:"",inputConditions:"",exclusions:"",risks:"",nextStep:"",status:"nhap",sentAt:"",decidedAt:""}),title:(e: GrowthRecord)=>`Đề xuất ${e.id}`},
  metricSnapshot:{kind:"metricSnapshot",label:"Ảnh chụp KPI",folder:"Reports/Snapshots",prefix:"10X-KPI",defaults:()=>({label:"",periodFrom:"",periodTo:"",campaignId:"",values:[]}),title:(e: GrowthRecord)=>e.label||e.id},
  meta:{kind:"meta",label:"Trạng thái hệ thống",folder:"_System",prefix:"10X-META",defaults:()=>({stepOverrides:{},activeRankingRunId:"",mrBrief:structuredClone(MR_BRIEF_DEFAULT),mrCriteria:[structuredClone(MR_CRITERIA_DEFAULT)],mrIntakeForms:[structuredClone(MR_INTAKE_FORM_DEFAULT)]}),title:()=>"Trạng thái hệ thống"},
};

/** Mã: 10X-CUS-000001 (thật) hoặc 10X-CUS-D00001 (demo). */
export function growthId(prefix: string, n: number, demo: boolean): string {
  return demo ? `${prefix}-D${String(n).padStart(5, '0')}` : `${prefix}-${String(n).padStart(6, '0')}`;
}

export function parseGrowthId(prefix: string, id: string): { n: number; demo: boolean } | null {
  if (!id.startsWith(prefix + '-')) return null;
  const m = /^(D)?(\d+)$/.exec(id.slice(prefix.length + 1));
  return m ? { n: Number(m[2]), demo: !!m[1] } : null;
}

export function growthTitle(kind: GrowthKind, r: GrowthRecord): string {
  return GROWTH_REGISTRY[kind].title(r).replace(/[\r\n#]/g, ' ').trim() || r.id;
}

/** Bản ghi mới đủ trường mặc định (revision 0: server đặt 1 khi ghi lần đầu). */
export function newGrowthRecord(kind: GrowthKind, id: string, isDemo: boolean, origin: string, at: string, data: GrowthFields = {}): GrowthRecord {
  const base = { schemaVersion: GROWTH_SCHEMA_VERSION, createdAt: at, updatedAt: at, revision: 0, isDemo, origin, deletedAt: null };
  const rec: GrowthFields = { id, ...base, ...GROWTH_REGISTRY[kind].defaults(), ...data };
  rec.id = id; // giữ vị trí khoá id đứng đầu như plugin
  return rec as GrowthRecord;
}

// ---- API ----

export interface GrowthLoadIssue {
  path: string;
  message: string;
  kind: 'corrupt' | 'duplicate-id' | 'read-only' | 'migrated';
}

export interface GrowthAuditEvent {
  id: string;
  at: string;
  action: string;
  kind: string;
  recordId?: string;
  summary: string;
  actor: string;
  isDemo: boolean;
}

export type GrowthRecordsByKind = Record<GrowthKind, GrowthRecord[]>;

export interface GrowthAllResponse {
  /** Thư mục dữ liệu tuyệt đối. */
  root: string;
  /** Gốc vault Obsidian tuyệt đối (đường dẫn đính kèm trong bản ghi tương đối với gốc này). */
  vaultRoot: string;
  /** Gốc dữ liệu tương đối với vault, vd "95 BUSINESS/10X Tony Business Growth OS". */
  rootInVault: string;
  exists: boolean;
  records: GrowthRecordsByKind;
  readOnlyIds: string[];
  issues: GrowthLoadIssue[];
  loadedAt: string;
}

export interface GrowthCreateRequest {
  data?: GrowthFields;
  isDemo?: boolean;
  origin?: string;
  /** Dòng nhật ký (mặc định "Tạo <nhãn>"). */
  summary?: string;
  actor?: string;
  /** Đặt mã cụ thể (nhập/khôi phục). */
  id?: string;
}

export interface GrowthSaveRequest {
  record: GrowthRecord;
  /** Ghi đè dù bản trên đĩa đã đổi (bản cũ trên đĩa được chép vào Backups/conflicts). */
  force?: boolean;
  /** Có thì ghi một dòng nhật ký. */
  summary?: string;
  action?: string;
  actor?: string;
}

export interface GrowthConflictBody {
  error: string;
  conflict: true;
  expected: number;
  found: number;
}

export interface GrowthBackupFile {
  format: 'kwho-backup';
  formatVersion: 1;
  createdAt: string;
  reason: string;
  pluginVersion: string;
  counts: Partial<Record<GrowthKind, number>>;
  records: { kind: GrowthKind; record: GrowthRecord }[];
}

export interface GrowthRestoreResult {
  created: number;
  updated: number;
  softDeleted: number;
}

export interface GrowthSettings {
  /** Tên người dùng (ghi vào lịch sử, người phụ trách). */
  userName: string;
  /** Xem dữ liệu demo thay cho dữ liệu thật. */
  demoMode: boolean;
  /** Dưới ngưỡng này thì báo "mẫu nhỏ". */
  smallSampleThreshold: number;
  defaultRevenueBasis: 'recognized' | 'collected' | 'signed-net';
}

export const GROWTH_SETTINGS_DEFAULT: GrowthSettings = {
  userName: '',
  demoMode: false,
  smallSampleThreshold: 5,
  defaultRevenueBasis: 'recognized',
};
