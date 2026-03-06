# GEO 系统生产部署指南

> 更新日期：2026-03-03  
> 技术栈：Next.js 16 + Hono + PostgreSQL 16 + Redis 7 + Qdrant 1.12.5 + Node 22

## 一、服务器选购建议

### 推荐配置

| 项目 | 推荐 | 说明 |
|---|---|---|
| 云厂商 | 阿里云 / 腾讯云 | 国内访问快，备案方便 |
| 机型 | 轻量应用服务器 或 ECS | 轻量更便宜，适合初期 |
| CPU | 2核 | 最低要求 |
| 内存 | 4GB（推荐 8GB） | PostgreSQL + Qdrant 吃内存 |
| 系统盘 | 60GB SSD | 装系统 + Docker 镜像 |
| 数据盘 | 40GB+ 云盘 | 挂载数据库存储（可后期扩容） |
| 操作系统 | Ubuntu 22.04 LTS | 稳定，Docker 支持好 |
| 带宽 | 5Mbps（按固定带宽） | 初期够用，可随时升级 |
| 地域 | 根据你的用户分布选择 | 华东/华南 |

### 预算参考（2026 年阿里云价格）

- **轻量应用服务器 2C4G**：约 ¥50-80/月
- **ECS 2C8G**：约 ¥150-200/月
- **域名**：¥30-60/年（.com）
- **SSL 证书**：免费（Let's Encrypt）

---

## 二、服务器初始化（拿到服务器后执行）

### 2.1 SSH 登录服务器

```bash
ssh root@你的服务器IP
```

### 2.2 安装 Docker

```bash
# 更新系统
apt update && apt upgrade -y

# 安装 Docker
curl -fsSL https://get.docker.com | sh

# 安装 Docker Compose 插件
apt install -y docker-compose-plugin

# 验证安装
docker --version
docker compose version

# 设置 Docker 开机自启
systemctl enable docker
```

### 2.3 配置防火墙

```bash
# 开放必要端口
ufw allow 22    # SSH
ufw allow 80    # HTTP
ufw allow 443   # HTTPS
ufw enable
```

### 2.4 创建项目目录

```bash
mkdir -p /opt/geo
cd /opt/geo
```

---

## 三、部署项目

### 3.1 上传代码

**方式一：Git 拉取（推荐）**

```bash
cd /opt/geo
# 先在服务器上安装 Git
apt install -y git

# 克隆仓库（换成你的仓库地址）
git clone https://你的仓库地址.git .
```

**方式二：本地打包上传**

在你的 Windows 上：
```powershell
# 在项目根目录执行（排除 node_modules）
tar --exclude='node_modules' --exclude='.next' --exclude='dist' -czf geo-project.tar.gz .

# 用 scp 上传
scp geo-project.tar.gz root@你的服务器IP:/opt/geo/
```

在服务器上：
```bash
cd /opt/geo
tar -xzf geo-project.tar.gz
rm geo-project.tar.gz
```

### 3.2 配置环境变量

```bash
cd /opt/geo/docker

# 复制模板
cp .env.production .env

# 编辑配置（填入真实值）
nano .env
```

**必须修改的项**：
- `DB_PASSWORD`：数据库密码（生成强密码：`openssl rand -base64 24`）
- `REDIS_PASSWORD`：Redis 密码（同上）
- `JWT_SECRET`：JWT 密钥（`openssl rand -base64 32`）
- `JWT_REFRESH_SECRET`：刷新令牌密钥（同上）
- `SMTP_*`：邮件服务配置（验证码发送必需）
- `DEEPSEEK_API_KEY`：你的 DeepSeek API Key（至少配一家 LLM）
- 其他 LLM Key（可选）：`QWEN_API_KEY`、`DOUBAO_API_KEY`、`WENXIN_API_KEY`、`KIMI_API_KEY`、`ZHIPU_API_KEY`、`SPARK_API_KEY`、`HUNYUAN_API_KEY`
- `YUNGOUOS_MCH_ID`、`YUNGOUOS_PAY_KEY`：支付配置
- `YUNGOUOS_NOTIFY_URL`：改为 `https://你的域名/api/v1/payment/notify`
- `WEB_URL`：改为 `https://你的域名`
- `DOMAIN`：你的域名

**上线前检查清单**：
- [ ] 所有密码/密钥已用随机强值替换
- [ ] SMTP 验证码发送测试通过
- [ ] 至少 1 个 LLM API Key 有效
- [ ] `seed.sql` 中的测试数据已清理
- [ ] Chrome 扩展的 `host_permissions` 已更新为生产域名

### 3.3 首次启动

```bash
cd /opt/geo/docker

# 构建并启动所有服务
docker compose -f docker-compose.prod.yml up -d --build

# 查看启动日志
docker compose -f docker-compose.prod.yml logs -f

# 查看各容器状态
docker compose -f docker-compose.prod.yml ps
```

正常启动后你会看到 5 个容器全部 `Up (healthy)`：
- `postgres`
- `redis`
- `qdrant`
- `api`
- `web`
- `nginx`

### 3.4 验证

```bash
# 检查 API 健康
curl http://localhost/api/v1/health

# 检查前端
curl -I http://localhost
```

---

## 四、域名与 HTTPS

### 4.1 域名解析

在域名服务商控制台添加 A 记录：
- 主机记录：`@` 或你想要的子域名
- 记录值：你的服务器公网 IP
- TTL：600

### 4.2 备案（必须）

国内服务器必须完成 ICP 备案才能使用域名。在阿里云/腾讯云控制台提交备案申请，通常需要 5-15 个工作日。

> 备案期间可以先用 IP 地址访问测试。

### 4.3 申请免费 SSL 证书

```bash
# 安装 certbot
apt install -y certbot

# 先停掉 nginx 容器释放 80 端口
docker compose -f docker-compose.prod.yml stop nginx

# 申请证书
certbot certonly --standalone -d 你的域名.com

# 复制证书到项目
cp /etc/letsencrypt/live/你的域名.com/fullchain.pem /opt/geo/docker/nginx/ssl/cert.pem
cp /etc/letsencrypt/live/你的域名.com/privkey.pem /opt/geo/docker/nginx/ssl/key.pem
```

### 4.4 启用 HTTPS

编辑 `/opt/geo/docker/nginx/nginx.conf`，取消以下注释：

```nginx
# 取消注释 HTTP → HTTPS 重定向
server {
    listen 80;
    server_name 你的域名.com;
    return 301 https://$host$request_uri;
}

# 在主 server 块中取消注释
listen 443 ssl http2;
ssl_certificate     /etc/nginx/ssl/cert.pem;
ssl_certificate_key /etc/nginx/ssl/key.pem;
ssl_protocols TLSv1.2 TLSv1.3;
```

```bash
# 重启 nginx
docker compose -f docker-compose.prod.yml restart nginx
```

### 4.5 证书自动续期

```bash
# 添加定时任务
crontab -e

# 添加以下行（每月 1 号凌晨 3 点自动续期）
0 3 1 * * certbot renew --pre-hook "docker compose -f /opt/geo/docker/docker-compose.prod.yml stop nginx" --post-hook "cp /etc/letsencrypt/live/你的域名.com/fullchain.pem /opt/geo/docker/nginx/ssl/cert.pem && cp /etc/letsencrypt/live/你的域名.com/privkey.pem /opt/geo/docker/nginx/ssl/key.pem && docker compose -f /opt/geo/docker/docker-compose.prod.yml start nginx"
```

---

## 五、日常运维命令

```bash
cd /opt/geo/docker

# 查看所有容器状态
docker compose -f docker-compose.prod.yml ps

# 查看某个服务日志
docker compose -f docker-compose.prod.yml logs -f api
docker compose -f docker-compose.prod.yml logs -f web

# 重启某个服务
docker compose -f docker-compose.prod.yml restart api

# 更新代码后重新部署
cd /opt/geo
git pull
cd docker
docker compose -f docker-compose.prod.yml up -d --build api web

# 进入数据库
docker compose -f docker-compose.prod.yml exec postgres psql -U geo -d geo

# 备份数据库
docker compose -f docker-compose.prod.yml exec postgres pg_dump -U geo geo > backup_$(date +%Y%m%d).sql

# 恢复数据库
cat backup_20260301.sql | docker compose -f docker-compose.prod.yml exec -T postgres psql -U geo -d geo
```

---

## 六、数据备份策略

```bash
# 创建备份脚本
cat > /opt/geo/backup.sh << 'SCRIPT'
#!/bin/bash
BACKUP_DIR=/opt/geo/backups
mkdir -p $BACKUP_DIR
DATE=$(date +%Y%m%d_%H%M%S)
docker compose -f /opt/geo/docker/docker-compose.prod.yml exec -T postgres pg_dump -U geo geo | gzip > $BACKUP_DIR/geo_$DATE.sql.gz
# 保留最近 30 天备份
find $BACKUP_DIR -name "*.sql.gz" -mtime +30 -delete
echo "[$DATE] Backup completed"
SCRIPT

chmod +x /opt/geo/backup.sh

# 添加每日备份定时任务
crontab -e
# 添加：每天凌晨 2 点备份
0 2 * * * /opt/geo/backup.sh >> /opt/geo/backups/backup.log 2>&1
```

---

## 七、故障排查

| 现象 | 排查方法 |
|---|---|
| 网站打不开 | `docker compose ps` 检查容器状态 |
| API 报 500 | `docker compose logs -f api` 查看错误日志 |
| 数据库连不上 | `docker compose logs postgres` 检查 PG 日志 |
| 内存不足 | `free -h` 查看内存，考虑升级或添加 swap |
| 磁盘满 | `df -h` 检查，`docker system prune` 清理无用镜像 |

### 添加 Swap（内存不足时的应急方案）

```bash
fallocate -l 4G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```
