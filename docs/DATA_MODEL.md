# 数据模型设计

> 版本：v1.2 | 日期：2026-03-03  
> ORM：Prisma | 数据库：PostgreSQL 16  
> 变更：  
> - v1.2 同步实际 Schema，新增 Subscription、UsageRecord、BoosterPurchase、PaymentOrder、GalleryImage 模型；User 新增 phone/planType/referralCode/SUPER_ADMIN；Company 新增 articleConfig/llmConfig；Publication 新增 maxRetries/idempotentKey  
> - v1.1 新增 KeywordTree、Persona、IndexingResult、LLMCallLog、ContentVersion、Pipeline 模型

---

## 1. ER 关系概览

```
User (1) ──── (N) SubAccounts (自关联)
User (1) ──── (1) Company
User (1) ──── (1) Subscription
User (1) ──── (N) UsageRecord
User (1) ──── (1) Wallet
Company (1) ── (N) Product
Company (1) ── (N) KnowledgeDoc
Company (1) ── (N) Persona
Company (1) ── (N) PlatformAccount
Company (1) ── (N) GalleryImage
Product (1) ── (N) KeywordTree (自关联层级)
Product (1) ── (N) Topic
Topic (1) ──── (N) Content
Content (1) ── (N) ContentVersion
Content (1) ── (N) QualityReport
Content (1) ── (N) Publication
Publication (1)─(N) Citation
Publication (1)─(N) IndexingResult
Wallet (1) ── (N) Transaction
ExtensionToken (独立认证表, userId unique)
LLMCallLog (独立日志表)
PaymentOrder (独立订单表)
BoosterPurchase (独立购买记录)
Pipeline (独立流水线表)
Job (独立异步任务表)
```

---

## 2. Prisma Schema

> 以下为实际代码中的 Schema（`apps/api/prisma/schema.prisma`），v1.2 已同步。

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ==================== 用户与认证 ====================

model User {
  id            String     @id @default(uuid())
  email         String     @unique
  phone         String?    @unique          // v1.2 新增
  role          UserRole   @default(OWNER)
  status        UserStatus @default(ACTIVE)
  planType      PlanType   @default(FREE)   // v1.2 新增
  referralCode  String?    @unique          // v1.2 新增
  referredBy    String?                     // v1.2 新增
  companyId     String?
  parentId      String?
  loginAttempts Int        @default(0)
  lockedUntil   DateTime?
  lastLoginAt   DateTime?
  createdAt     DateTime   @default(now())
  updatedAt     DateTime   @updatedAt

  company       Company?       @relation(fields: [companyId], references: [id])
  parent        User?          @relation("SubAccounts", fields: [parentId], references: [id])
  subAccounts   User[]         @relation("SubAccounts")
  wallet        Wallet?
  verifications VerificationCode[]
  subscription  Subscription?               // v1.2 新增
  usageRecords  UsageRecord[]               // v1.2 新增

  @@map("users")
}

enum UserRole {
  SUPER_ADMIN   // v1.2 新增
  OWNER
  OPERATOR
  VIEWER
}

enum UserStatus {
  ACTIVE
  INVITED
  DISABLED
}

enum PlanType {    // v1.2 新增
  FREE
  REFERRAL
  YEARLY_STARTER
  YEARLY_PRO
  YEARLY_ULTIMATE
}

// ==================== 订阅与用量 (v1.2 新增) ====================

model Subscription {
  id                 String             @id @default(uuid())
  userId             String             @unique
  planType           PlanType
  status             SubscriptionStatus @default(ACTIVE)
  currentPeriodStart DateTime
  currentPeriodEnd   DateTime
  cancelledAt        DateTime?
  createdAt          DateTime           @default(now())
  updatedAt          DateTime           @updatedAt

  user User @relation(fields: [userId], references: [id])

  @@index([userId, status])
  @@map("subscriptions")
}

enum SubscriptionStatus {
  ACTIVE
  EXPIRED
  CANCELLED
}

model UsageRecord {
  id        String    @id @default(uuid())
  userId    String
  type      UsageType
  count     Int       @default(1)
  periodKey String    // "2026-03" 月份标识

  user User @relation(fields: [userId], references: [id])

  @@index([userId, type, periodKey])
  @@map("usage_records")
}

enum UsageType {
  ARTICLE_GENERATE
  KEYWORD_DISTILL
  PUBLISH
}

model BoosterPurchase {
  id         String   @id @default(uuid())
  userId     String
  packId     String
  articles   Int
  distills   Int
  publishes  Int
  priceCents Int
  periodKey  String
  createdAt  DateTime @default(now())

  @@index([userId, periodKey])
  @@map("booster_purchases")
}

model VerificationCode {
  id        String   @id @default(uuid())
  userId    String?
  email     String
  code      String
  type      VerificationType
  expiresAt DateTime
  usedAt    DateTime?
  createdAt DateTime @default(now())

  user      User?    @relation(fields: [userId], references: [id])

  @@index([email, code])
  @@map("verification_codes")
}

enum VerificationType {
  REGISTER
  LOGIN
}

// ==================== 企业与产品 ====================

model Company {
  id            String   @id @default(uuid())
  name          String
  industry      String
  description   String?
  website       String?
  articleConfig Json?    // v1.2 新增：写作配置（人设/语气/字数/受众/禁用词）
  llmConfig     Json?    // v1.2 新增：LLM 配置（preferredProvider/providers/apiKeys）
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  users            User[]
  products         Product[]
  knowledgeDocs    KnowledgeDoc[]
  personas         Persona[]
  galleryImages    GalleryImage[]      // v1.2 新增
  platformAccounts PlatformAccount[]   // v1.2 从 Publication 移至 Company 直属

  @@map("companies")
}

model Product {
  id          String   @id @default(uuid())
  companyId   String
  name        String
  description String?
  keywords    Json?    // 产品核心关键词
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  company     Company  @relation(fields: [companyId], references: [id])
  topics      Topic[]
  keywordTrees KeywordTree[]

  @@map("products")
}

// ==================== 知识库 ====================

model KnowledgeDoc {
  id          String   @id @default(uuid())
  companyId   String
  title       String
  content     String   @db.Text
  sourceType  String   // pdf, word, markdown, url
  sourceUrl   String?
  embeddingId String?  // Qdrant 向量 ID
  entities    Json?    // 提取的关键实体
  summary     String?  @db.Text
  status      KnowledgeStatus @default(PROCESSING)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  company     Company  @relation(fields: [companyId], references: [id])

  @@map("knowledge_docs")
}

enum KnowledgeStatus {
  PROCESSING
  READY
  FAILED
}

// ==================== 关键词蒸馏 ====================

model KeywordTree {
  id        String   @id @default(uuid())
  productId String
  level     KeywordLevel
  keyword   String
  parentId  String?  // 父级关键词 ID，顶层为 null
  score     Float?   // 关键词热度/潜力分数
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  product   Product  @relation(fields: [productId], references: [id])
  parent    KeywordTree?  @relation("KeywordHierarchy", fields: [parentId], references: [id])
  children  KeywordTree[] @relation("KeywordHierarchy")

  @@index([productId, level])
  @@map("keyword_trees")
}

enum KeywordLevel {
  INDUSTRY
  MID
  LONGTAIL
}

// ==================== Persona ====================

model Persona {
  id           String   @id @default(uuid())
  companyId    String
  name         String   // 如"采购经理""学生""技术人员"
  description  String?
  systemPrompt String   @db.Text
  type         PersonaType @default(CUSTOM)
  createdAt    DateTime @default(now())

  company      Company  @relation(fields: [companyId], references: [id])
  citations    Citation[]

  @@map("personas")
}

enum PersonaType {
  SYSTEM   // 系统预置
  CUSTOM   // 用户自定义
}

// ==================== 选题 ====================

model Topic {
  id              String      @id @default(uuid())
  productId       String
  title           String
  keywords        Json        // { main: string[], longTail: string[] }
  angle           String?     // 差异化角度
  estimatedScore  Float?      // 预估引用分数 0-1
  status          TopicStatus @default(DRAFT)
  jobId           String?     // 生成任务 ID
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt

  product         Product     @relation(fields: [productId], references: [id])
  contents        Content[]

  @@map("topics")
}

enum TopicStatus {
  DRAFT
  APPROVED
  GENERATING
  ARCHIVED
}

// ==================== 内容 ====================

model Content {
  id              String        @id @default(uuid())
  topicId         String
  title           String
  content         String        @db.Text  // Markdown 格式
  contentHtml     String?       @db.Text  // HTML 格式
  schemaOrg       Json?         // Schema.org JSON-LD
  wordCount       Int?
  llmProvider     String?       // 使用的 LLM
  llmTokensUsed   Int?
  status          ContentStatus @default(DRAFT)
  jobId           String?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  topic           Topic         @relation(fields: [topicId], references: [id])
  qualityReports  QualityReport[]
  publications    Publication[]
  versions        ContentVersion[]

  @@map("contents")
}

enum ContentStatus {
  DRAFT
  GENERATING
  GENERATED
  CHECKED
  PUBLISHED
  FAILED
}

// ==================== 内容版本 ====================

model ContentVersion {
  id          String   @id @default(uuid())
  contentId   String
  version     Int
  title       String
  content     String   @db.Text
  contentHtml String?  @db.Text
  schemaOrg   Json?
  angle       String?  // 生成角度
  llmProvider String?
  createdAt   DateTime @default(now())

  contentRef  Content  @relation(fields: [contentId], references: [id])

  @@unique([contentId, version])
  @@map("content_versions")
}

// ==================== 质量检查 ====================

model QualityReport {
  id              String   @id @default(uuid())
  contentId       String
  overallScore    Float    // 0-100
  passed          Boolean
  checks          Json     // [{ rule, name, passed, detail, fix? }]
  originalityScore Float?  // 原创度 0-100
  sensitiveWords  Json?    // 命中的敏感词列表
  createdAt       DateTime @default(now())

  content         Content  @relation(fields: [contentId], references: [id])

  @@map("quality_reports")
}

// ==================== 发布 ====================

model Publication {
  id            String        @id @default(uuid())
  contentId     String
  platform      String
  accountId     String?
  url           String?
  status        PublishStatus @default(QUEUED)
  retryCount    Int           @default(0)
  maxRetries    Int           @default(3)     // v1.2 新增
  errorMsg      String?
  idempotentKey String?       @unique         // v1.2 新增：防重复发布
  publishedAt   DateTime?
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt

  content         Content          @relation(fields: [contentId], references: [id])
  account         PlatformAccount? @relation(fields: [accountId], references: [id])
  citations       Citation[]
  indexingResults IndexingResult[]

  @@index([status])                           // v1.2 新增索引
  @@map("publications")
}

enum PublishStatus {
  QUEUED              // 后端已创建任务
  PENDING_EXTENSION   // 等待插件拉取执行
  PUBLISHING          // 插件正在执行发布
  SUCCESS             // 发布成功
  FAILED              // 发布失败
  RETRYING            // 重试中
}

model PlatformAccount {
  id           String           @id @default(uuid())
  companyId    String
  platform     String
  displayName  String           // 平台显示名称（如"知乎-张三"）
  username     String?          // 平台用户名（插件回传）
  avatarUrl    String?          // 平台头像（插件回传）
  profileUrl   String?          // 平台主页链接（插件回传）
  status       AccountLinkStatus @default(PENDING)
  healthStatus String           @default("healthy") // healthy, warning, banned
  lastUsedAt   DateTime?
  createdAt    DateTime         @default(now())
  updatedAt    DateTime         @updatedAt

  company      Company          @relation(fields: [companyId], references: [id])
  publications Publication[]

  @@unique([companyId, platform, displayName])
  @@map("platform_accounts")
}

enum AccountLinkStatus {
  PENDING     // 等待插件确认登录
  CONNECTED   // 插件已确认登录态有效
  EXPIRED     // 登录态过期
  BANNED      // 账号被封
}

// 插件连接令牌
model ExtensionToken {
  id        String   @id @default(uuid())
  userId    String   @unique
  companyId String
  token     String   @unique
  userAgent String?
  lastSeen  DateTime?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([token])
  @@map("extension_tokens")
}

// ==================== 引用监测 ====================

model Citation {
  id              String   @id @default(uuid())
  publicationId   String
  aiModel         String   // doubao, deepseek, qwen
  queryKeyword    String
  personaId       String?  // 查询使用的 Persona
  citationPosition Int?    // 第几条结果
  citationContext String?  @db.Text
  extractedKeywords Json?  // 从 AI 回复中自动提取的关键词
  similarity      Float?   // 与原文相似度
  detectedAt      DateTime @default(now())

  publication     Publication @relation(fields: [publicationId], references: [id])
  persona         Persona?    @relation(fields: [personaId], references: [id])

  @@index([aiModel, detectedAt])
  @@index([publicationId])
  @@map("citations")
}

// ==================== 收录验证 ====================

model IndexingResult {
  id              String        @id @default(uuid())
  publicationId   String
  aiModel         String        // doubao, deepseek, qwen
  indexed         Boolean
  suggestion      String?       // 未收录时的优化建议
  verifiedAt      DateTime      @default(now())

  publication     Publication   @relation(fields: [publicationId], references: [id])

  @@index([publicationId, aiModel])
  @@map("indexing_results")
}

// ==================== LLM 调用日志 ====================

model LLMCallLog {
  id          String   @id @default(uuid())
  provider    String   // doubao, deepseek, qwen
  model       String   // 具体模型名
  purpose     String   // topic_generate, content_generate, keyword_distill, citation_monitor
  latencyMs   Int
  tokensUsed  Int
  success     Boolean
  errorMsg    String?
  userId      String?
  createdAt   DateTime @default(now())

  @@index([provider, createdAt])
  @@index([purpose, createdAt])
  @@map("llm_call_logs")
}

// ==================== 流水线 ====================

model Pipeline {
  id          String         @id @default(uuid())
  userId      String
  status      PipelineStatus @default(RUNNING)
  steps       Json           // [{ step, status, jobId?, error? }]
  topicIds    Json           // 关联的选题 ID 列表
  platform    String?
  accountId   String?
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt

  @@index([userId, status])
  @@map("pipelines")
}

enum PipelineStatus {
  RUNNING
  PAUSED
  COMPLETED
  FAILED
}

// ==================== 计费 ====================

model Wallet {
  id        String   @id @default(uuid())
  userId    String   @unique
  balance   Int      @default(0) // 单位：分
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  user         User          @relation(fields: [userId], references: [id])
  transactions Transaction[]

  @@map("wallets")
}

model Transaction {
  id          String          @id @default(uuid())
  walletId    String
  type        TransactionType
  amount      Int             // 单位：分，正数为充值，负数为消费
  description String?
  referenceId String?         // 关联的业务 ID（如 contentId）
  createdAt   DateTime        @default(now())

  wallet      Wallet          @relation(fields: [walletId], references: [id])

  @@index([walletId, createdAt])
  @@map("transactions")
}

enum TransactionType {
  RECHARGE
  CONSUME_TOPIC
  CONSUME_CONTENT
  CONSUME_PUBLISH
  CONSUME_MONITOR
}

// ==================== 支付订单 (v1.2 新增) ====================

model PaymentOrder {
  id         String        @id @default(uuid())
  userId     String
  outTradeNo String        @unique
  orderNo    String?       // YunGouOS 平台订单号
  payNo      String?       // 微信/支付宝交易号
  type       PaymentType
  targetId   String        // planType 或 packId
  totalFee   Int           // 分
  status     PaymentStatus @default(PENDING)
  payUrl     String?       @db.Text
  paidAt     DateTime?
  expiredAt  DateTime
  createdAt  DateTime      @default(now())
  updatedAt  DateTime      @updatedAt

  @@index([userId, status])
  @@index([outTradeNo])
  @@map("payment_orders")
}

enum PaymentType {
  UPGRADE
  BOOSTER
}

enum PaymentStatus {
  PENDING
  PAID
  EXPIRED
  REFUNDED
}

// ==================== 异步任务 ====================

model Job {
  id          String    @id @default(uuid())
  type        String    // topic_generate, content_generate, publish, citation_monitor
  status      JobStatus @default(PENDING)
  progress    Int       @default(0) // 0-100
  input       Json?
  result      Json?
  error       String?
  userId      String
  createdAt   DateTime  @default(now())
  completedAt DateTime?
  updatedAt   DateTime  @updatedAt

  @@index([userId, status])
  @@map("jobs")
}

enum JobStatus {
  PENDING
  PROCESSING
  COMPLETED
  FAILED
}

// ==================== 图库 (v1.2 新增) ====================

model GalleryImage {
  id        String   @id @default(uuid())
  companyId String
  albumName String   @default("默认相册")
  fileName  String
  filePath  String
  fileSize  Int
  mimeType  String
  tags      Json?
  createdAt DateTime @default(now())

  company Company @relation(fields: [companyId], references: [id])

  @@index([companyId, albumName])
  @@map("gallery_images")
}
```

---

## 3. 索引策略

| 表 | 索引 | 类型 | 用途 |
|---|---|---|---|
| users | email | UNIQUE | 登录查询 |
| users | phone | UNIQUE | 手机号查询（可选） |
| users | referralCode | UNIQUE | 推荐码查询 |
| subscriptions | (userId, status) | COMPOSITE | 订阅状态查询 |
| usage_records | (userId, type, periodKey) | COMPOSITE | 用量统计查询 |
| booster_purchases | (userId, periodKey) | COMPOSITE | 充值包查询 |
| verification_codes | (email, code) | COMPOSITE | 验证码校验 |
| keyword_trees | (productId, level) | COMPOSITE | 按产品/层级查关键词 |
| citations | (aiModel, detectedAt) | COMPOSITE | 按模型查引用趋势 |
| citations | publicationId | INDEX | 按发布查引用 |
| publications | status | INDEX | 按状态查发布任务 |
| publications | idempotentKey | UNIQUE | 幂等防重 |
| transactions | (walletId, createdAt) | COMPOSITE | 消费记录查询 |
| payment_orders | (userId, status) | COMPOSITE | 用户订单查询 |
| payment_orders | outTradeNo | UNIQUE | 支付回调查询 |
| jobs | (userId, status) | COMPOSITE | 用户任务查询 |
| extension_tokens | token | UNIQUE | 插件认证 |
| platform_accounts | (companyId, platform, displayName) | UNIQUE | 防重复关联 |
| gallery_images | (companyId, albumName) | COMPOSITE | 按企业/相册查图片 |
| llm_call_logs | (provider, createdAt) | COMPOSITE | 按 Provider 查调用日志 |
| llm_call_logs | (purpose, createdAt) | COMPOSITE | 按用途查调用日志 |
| indexing_results | (publicationId, aiModel) | COMPOSITE | 按发布查收录 |
| pipelines | (userId, status) | COMPOSITE | 用户流水线查询 |
| content_versions | (contentId, version) | UNIQUE | 版本唯一性 |

---

## 4. 向量数据库（Qdrant）

知识库的语义检索使用 Qdrant，不在 PostgreSQL 中存储向量。

```
Collection: knowledge_embeddings
  - id: uuid (与 knowledge_docs.embeddingId 对应)
  - vector: float[1024] (embedding 维度取决于模型)
  - payload:
      - companyId: string
      - docId: string
      - chunkIndex: int
      - chunkText: string (原文片段)
```

分块策略：每 500 字切分一个 chunk，相邻 chunk 有 100 字重叠。
