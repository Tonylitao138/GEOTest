# GEO 云服务器部署指南

在已购买的云服务器上部署 GEO，使他人可通过浏览器访问。  
**约定**：本文所有「在服务器执行」的命令均以 **root** 登录，无需输入 `sudo`。

---

## 一、部署前准备

### 1.1 服务器与文档中的路径

- **项目在服务器上的目录**：`/opt/geo`（全文统一，不要改成 `/home/ubuntu/GEOTest` 等）。
- **公网 IP**：在云控制台 → 实例详情 → **公网 IP** 查看（例如 `47.107.72.94`）。
- **root 密码**：购买实例时设置的密码，用于 SSH 登录。

### 1.2 命令里的特殊字符说明

| 字符/写法 | 含义 | 是否要一起复制 |
|-----------|------|----------------|
| `#` 及后面内容 | 注释，不执行 | 可不复制，仅作说明 |
| `&&` | 前一条成功后再执行后一条 | 要，整行一起复制 |
| `|` | 管道：前一个命令输出给后一个 | 要，整行一起复制 |
| `$` | 变量或环境变量 | 要，整行一起复制 |
| `>`、`>>` | 重定向到文件（覆盖 / 追加） | 要 |
| `\` 结尾 | 换行续写，下一行仍是同一条命令 | 要，或合并成一行 |
| 反引号 `` ` `` | 命令替换（用命令输出作为参数） | 要 |

---

## 二、安全组（必须先做，否则无法 SSH 和访问网站）

在 **云控制台** 操作（阿里云 / 腾讯云等）：

1. 打开 **实例** → 选中你的 ECS → **安全组**（或「网络与安全组」→ 安全组）。
2. 入方向 **添加规则**：

| 端口 | 协议 | 授权对象 | 说明 |
|------|------|----------|------|
| 22 | TCP | 0.0.0.0/0 | SSH 登录 |
| 80 | TCP | 0.0.0.0/0 | HTTP |
| 443 | TCP | 0.0.0.0/0 | HTTPS（备案后可选） |

保存后生效。**未放行 22 则无法 SSH，未放行 80 则无法用浏览器访问。**

---

## 三、SSH 登录服务器

在 **本机** 打开 PowerShell 或 CMD，执行（把 `47.107.72.94` 换成你的公网 IP）：

```bash
ssh root@47.107.72.94
```

- 提示输入密码时，粘贴或输入 root 密码（输入时不显示，输完回车即可）。
- 连接成功后，命令行前会出现 `root@xxx`，表示已在服务器上。  
- 若一段时间后提示符变回本机路径（如 `C:\Users\...`），说明已断开，重新执行上面命令即可。

---

## 四、服务器初始化（均在服务器上执行）

以下命令**整行复制**到已 SSH 进去的终端执行。**root 登录时不要加 `sudo`。**

### 4.1 更新系统并安装 Docker

```bash
apt update && apt upgrade -y
```

```bash
curl -fsSL https://get.docker.com | sh
```

- `|` 是管道符：把左边命令的输出交给右边命令。整行一起复制。

```bash
apt install -y docker-compose-plugin git
```

```bash
systemctl enable docker
```

### 4.2 验证 Docker 是否安装成功

```bash
docker --version
docker compose version
```

出现版本号（如 `Docker version 29.3.0`、`Docker Compose version v5.1.0`）即表示安装成功。

### 4.3 防火墙放行端口

```bash
ufw allow 22
ufw allow 80
ufw allow 443
ufw enable
```

若提示确认，输入 `y` 回车。

### 4.4 创建项目目录

```bash
mkdir -p /opt/geo
cd /opt/geo
```

- `-p`：若目录已存在不报错，若父目录不存在会一并创建。

---

## 五、上传代码到服务器

### 方式 A：本机打包后用 SCP 上传（无 Git 时用）

**在本地 Windows 的 PowerShell 中执行**（不是在 SSH 窗口里）：

```powershell
cd F:\GEOTest
```

```powershell
tar --exclude='node_modules' --exclude='.next' --exclude='dist' -czf geo-project.tar.gz .
```

- `--exclude='...'`：打包时排除这些目录，减小体积。  
- 最后一个 `.` 表示当前目录，要保留。

```powershell
scp geo-project.tar.gz root@47.107.72.94:/opt/geo/
```

- 把 `47.107.72.94` 换成你的服务器公网 IP。  
- 会提示输入 root 密码。

上传完成后，**回到 SSH 窗口（服务器上）** 执行：

```bash
cd /opt/geo
tar -xzf geo-project.tar.gz
rm geo-project.tar.gz
```

- `-xzf`：解压 `.tar.gz` 文件。`rm` 删除压缩包以节省空间。

### 方式 B：服务器用 Git 拉取（有 Git 仓库时用）

在**服务器**上执行：

```bash
cd /opt/geo
apt install -y git
git clone https://你的仓库地址.git .
```

- 末尾的 `.` 表示克隆到当前目录 `/opt/geo`，不要省略。

---

## 六、配置环境变量

配置项较多，建议用 **方式 B（本地编辑再上传）**，避免 SSH 断开导致白填。

### 方式 A：在服务器上用 nano 编辑（易因断开来不及）

```bash
cd /opt/geo/docker
cp .env.production .env
nano .env
```

- 修改完成后：`Ctrl+O` 保存，回车，`Ctrl+X` 退出。  
- 若 SSH 经常断开，改用下面的方式 B。

### 方式 B：本地编辑后上传（推荐，不怕断开）

1. **在服务器上只生成 4 个随机密码**（连上 SSH 后快速执行完即可断开）：
   ```bash
   openssl rand -base64 24
   openssl rand -base64 24
   openssl rand -base64 32
   openssl rand -base64 32
   ```
   依次把 4 段输出复制到记事本，对应：DB_PASSWORD、REDIS_PASSWORD、JWT_SECRET、JWT_REFRESH_SECRET。

2. **在本地电脑**打开 `F:\GEOTest\docker\.env.production`，用记事本或 VS Code 编辑，填好所有必填项后**另存为** `F:\GEOTest\docker\.env`（或改完直接重命名为 `.env`）。保存时编码选 **UTF-8**。

3. **上传 .env 到服务器**（在本地 PowerShell 执行，把 IP 换成你的）：
   ```powershell
   scp F:\GEOTest\docker\.env root@47.107.72.94:/opt/geo/docker/.env
   ```
   输入 root 密码后即上传完成，无需在服务器上敲 nano。

**必填 / 可选说明**（等号两边不要加空格，值不要加引号）：

| 变量 | 说明 | 示例/生成方式 | 何时必填 |
|------|------|----------------|----------|
| `DB_PASSWORD` | 数据库密码 | 在服务器执行 `openssl rand -base64 24`，把输出粘贴进去（不要带反引号） | **必填**，否则服务起不来 |
| `REDIS_PASSWORD` | Redis 密码 | 再执行一次 `openssl rand -base64 24` 生成另一个 | **必填** |
| `JWT_SECRET` | JWT 密钥 | `openssl rand -base64 32` | **必填** |
| `JWT_REFRESH_SECRET` | 刷新令牌密钥 | 再执行一次 `openssl rand -base64 32` | **必填** |
| `SMTP_USER` | 发件邮箱 | 如 QQ 邮箱地址 | **必填**，否则无法发验证码、无法注册/登录 |
| `SMTP_PASS` | 邮箱授权码 | QQ 邮箱：设置 → 账户 → POP3/SMTP → 生成授权码 | **必填** |
| `DEEPSEEK_API_KEY` | DeepSeek API Key | 至少配置一个 LLM | **必填**，否则文章生成等不可用 |
| `WEB_URL` | 前端访问地址 | 备案前填 `http://47.107.72.94`（换成你的公网 IP） | **必填**，否则跨域可能异常 |
| `YUNGOUOS_NOTIFY_URL` | 支付回调地址 | 备案前可填 `http://47.107.72.94/api/v1/payment/notify` | 开通支付后再改正确地址即可 |
| `DOMAIN` | 域名 | 备案前可填公网 IP 或域名，如 `47.107.72.94` | 可先随便填，备案后改成域名 |
| `YUNGOUOS_MCH_ID` | 云购支付商户号 | 开通云购后填写 | **可先不填**，支付功能暂不可用 |
| `YUNGOUOS_PAY_KEY` | 云购支付密钥 | 同上 | **可先不填** |

**可选**：`DOUBAO_API_KEY`、`QWEN_API_KEY` 等，按需填写。  

**备案前、未开通支付时**：上面表格里标「必填」的必须改；云购两项可留空；`WEB_URL`、`YUNGOUOS_NOTIFY_URL`、`DOMAIN` 先用公网 IP 即可。

---

## 七、首次构建并启动

**在服务器上**执行：

```bash
cd /opt/geo/docker
docker compose -f docker-compose.prod.yml up -d --build
```

- `-f docker-compose.prod.yml`：指定使用的 compose 文件。  
- `up -d`：后台运行。`--build`：构建镜像（首次或代码更新后需要）。  
- 首次会拉镜像、构建，可能需要几分钟。

查看是否都启动成功：

```bash
docker compose -f docker-compose.prod.yml ps
```

应看到 `postgres`、`redis`、`qdrant`、`api`、`web`、`nginx` 均为 **Up**。  
查看实时日志（排查报错时用）：

```bash
docker compose -f docker-compose.prod.yml logs -f
```

按 `Ctrl+C` 退出日志，不关停服务。

---

## 八、验证与设置管理员

### 8.1 浏览器访问

在浏览器打开：`http://你的公网IP`（如 `http://47.107.72.94`）。  
应看到 GEO 首页，可注册、登录。

### 8.2 设置超级管理员（可选）

需要进管理后台时，在**服务器**上执行：

```bash
cd /opt/geo/docker
docker compose -f docker-compose.prod.yml exec api sh
```

进入容器后执行（把邮箱换成要设为管理员的账号）：

```bash
npx tsx scripts/set-admin.ts 你的邮箱@example.com
```

执行完输入 `exit` 退出容器。  
该账号登录后即可访问「管理后台」。

---

## 九、域名与 HTTPS（备案通过后做）

### 9.1 域名解析

在域名服务商控制台添加 **A 记录**：

- 主机记录：`@`（代表根域名）或 `www`  
- 记录类型：A  
- 记录值：你的服务器公网 IP  
- TTL：600

### 9.2 申请 SSL 证书（Let's Encrypt）

在**服务器**上执行（把 `你的域名.com` 换成实际域名）：

```bash
apt install -y certbot
cd /opt/geo/docker
docker compose -f docker-compose.prod.yml stop nginx
```

```bash
certbot certonly --standalone -d 你的域名.com
```

按提示输入邮箱、同意条款。证书生成后：

```bash
mkdir -p /opt/geo/docker/nginx/ssl
cp /etc/letsencrypt/live/你的域名.com/fullchain.pem /opt/geo/docker/nginx/ssl/cert.pem
cp /etc/letsencrypt/live/你的域名.com/privkey.pem /opt/geo/docker/nginx/ssl/key.pem
```

```bash
docker compose -f docker-compose.prod.yml start nginx
```

### 9.3 启用 HTTPS

编辑 Nginx 配置：

```bash
nano /opt/geo/docker/nginx/nginx.conf
```

- 取消「HTTP → HTTPS 重定向」那一块 `server { ... }` 的注释。  
- 在主 `server` 块中取消 `listen 443 ssl http2` 及下面三行 `ssl_*` 的注释。  
- 把其中的 `你的域名.com` 改成你的真实域名。  
保存退出后重启 Nginx：

```bash
cd /opt/geo/docker
docker compose -f docker-compose.prod.yml restart nginx
```

然后更新 `docker/.env` 中的 `WEB_URL`、`YUNGOUOS_NOTIFY_URL`、`DOMAIN` 为 `https://你的域名` 形式，并重启 api：

```bash
docker compose -f docker-compose.prod.yml restart api
```

---

## 十、日常运维命令（均在服务器执行）

以下命令默认已 `cd /opt/geo/docker`，若未进入请先执行该句。

| 操作 | 命令 |
|------|------|
| 查看容器状态 | `docker compose -f docker-compose.prod.yml ps` |
| 查看 API 日志 | `docker compose -f docker-compose.prod.yml logs -f api` |
| 查看 Web 日志 | `docker compose -f docker-compose.prod.yml logs -f web` |
| 重启 API | `docker compose -f docker-compose.prod.yml restart api` |
| 重启 Nginx | `docker compose -f docker-compose.prod.yml restart nginx` |
| 停止所有服务 | `docker compose -f docker-compose.prod.yml down` |
| 启动所有服务 | `docker compose -f docker-compose.prod.yml up -d` |

**更新代码后重新构建并启动**（若用 Git）：

```bash
cd /opt/geo
git pull
cd docker
docker compose -f docker-compose.prod.yml up -d --build api web
```

若为手动上传新代码包，则在 `/opt/geo` 解压覆盖后，再执行上面的 `docker compose ... up -d --build api web`。

---

## 十一、本地改代码后如何更新到服务器

1. **在本地**（如 `F:\GEOTest`）修改、测试。  
2. **若用 Git**：提交并推送到远程；在服务器上 `cd /opt/geo && git pull`，再执行第十节的「更新代码后重新构建」命令。  
3. **若不用 Git**：按第五节「方式 A」重新打包、`scp` 上传，在服务器上解压到 `/opt/geo`（覆盖），再在 `/opt/geo/docker` 执行：  
   `docker compose -f docker-compose.prod.yml up -d --build api web`。

---

## 十二、故障排查

| 现象 | 建议操作 |
|------|----------|
| 网站打不开 | 检查安全组是否放行 80；执行 `docker compose -f docker-compose.prod.yml ps` 看容器是否均为 Up |
| API 报 500 | `docker compose -f docker-compose.prod.yml logs -f api` 看错误信息 |
| SSH 连不上 | 检查安全组是否放行 22；确认 IP 与 root 密码正确 |
| 内存不足 | `free -h` 查看；可加 swap 或升配 |
| 磁盘满 | `df -h` 查看；可执行 `docker system prune` 清理未用镜像 |

---

*文档更新日期：2026-03*
