/**
 * 阿里云号码认证服务 - 短信认证
 * 文档: https://help.aliyun.com/zh/pnvs/developer-reference/api-dypnsapi-2017-05-25-sendsmsverifycode
 * 使用 SendSmsVerifyCode 接口（验证码由阿里云生成并返回）
 */

// 动态读取，避免模块加载时固化旧的系统环境变量值
function getConfig() {
  return {
    accessKeyId: (process.env.ALI_SMS_ACCESS_KEY_ID || '').trim(),
    accessKeySecret: (process.env.ALI_SMS_ACCESS_KEY_SECRET || '').trim(),
    signName: (process.env.ALI_SMS_SIGN_NAME || '').trim(),
    templateCode: (process.env.ALI_SMS_TEMPLATE_CODE || '').trim(),
    validMin: Number(process.env.ALI_SMS_VALID_MIN) || 10,
  };
}

function isConfigured(): boolean {
  const c = getConfig();
  return !!(c.accessKeyId && c.accessKeySecret && c.templateCode);
}

/** 调用阿里云 SendSmsVerifyCode，返回阿里云生成的验证码 */
async function sendViAliCloud(phone: string): Promise<string> {
  const crypto = await import('crypto');
  const { accessKeyId, accessKeySecret, signName, templateCode, validMin } = getConfig();

  const templateParam = JSON.stringify({ code: '##code##', min: String(validMin) });

  const params: Record<string, string> = {
    AccessKeyId: accessKeyId,
    Action: 'SendSmsVerifyCode',
    Format: 'JSON',
    PhoneNumber: phone,
    SignName: signName,
    SignatureMethod: 'HMAC-SHA1',
    SignatureNonce: crypto.randomBytes(16).toString('hex'),
    SignatureVersion: '1.0',
    TemplateCode: templateCode,
    TemplateParam: templateParam,
    Timestamp: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    ValidTime: String(validMin * 60),
    CodeLength: '6',
    CodeType: '1',
    ReturnVerifyCode: 'true',
    Version: '2017-05-25',
  };

  const sortedKeys = Object.keys(params).sort();
  const canonicalQueryString = sortedKeys
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
    .join('&');

  const stringToSign = `POST&${encodeURIComponent('/')}&${encodeURIComponent(canonicalQueryString)}`;
  const hmac = crypto.createHmac('sha1', accessKeySecret + '&');
  const signature = hmac.update(stringToSign).digest('base64');

  const body = new URLSearchParams({ ...params, Signature: signature });

  const response = await fetch('https://dypnsapi.aliyuncs.com/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const raw = await response.text();
  let result: { Code?: string; Message?: string; Model?: { VerifyCode?: string } };
  try {
    result = JSON.parse(raw);
  } catch {
    console.error('[SMS] 阿里云返回非 JSON:', raw.slice(0, 500));
    throw new Error(`阿里云短信接口响应异常（HTTP ${response.status}），请检查网络或 AccessKey`);
  }

  const resultCode = result.Code || '';
  if (resultCode !== 'OK') {
    const msg = result.Message || raw.slice(0, 200);
    console.error('[SMS] 阿里云错误:', resultCode, msg);
    throw new Error(`阿里云短信: ${resultCode} — ${msg}`);
  }

  const verifyCode = result.Model?.VerifyCode;
  if (!verifyCode) {
    throw new Error('阿里云未返回验证码，请检查 ReturnVerifyCode 参数');
  }

  return verifyCode;
}

/**
 * 发送短信验证码。
 * - 已配置阿里云：调用 SendSmsVerifyCode，阿里云生成并下发验证码
 * - 未配置（开发/测试）：跳过发送，固定返回 888888
 */
export async function sendSmsCode(phone: string): Promise<string> {
  if (!isConfigured()) {
    const devCode = '888888';
    console.log(`[SMS] 未配置阿里云，跳过发送。验证码: ${devCode} -> ${phone}`);
    return devCode;
  }
  return sendViAliCloud(phone);
}

/** 调用阿里云 CheckSmsVerifyCode 核验验证码，返回是否通过 */
async function checkViAliCloud(phone: string, verifyCode: string): Promise<boolean> {
  const crypto = await import('crypto');
  const { accessKeyId, accessKeySecret } = getConfig();

  const params: Record<string, string> = {
    AccessKeyId: accessKeyId,
    Action: 'CheckSmsVerifyCode',
    Format: 'JSON',
    PhoneNumber: phone,
    SignatureMethod: 'HMAC-SHA1',
    SignatureNonce: crypto.randomBytes(16).toString('hex'),
    SignatureVersion: '1.0',
    Timestamp: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    VerifyCode: verifyCode,
    Version: '2017-05-25',
  };

  const sortedKeys = Object.keys(params).sort();
  const canonicalQueryString = sortedKeys
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
    .join('&');

  const stringToSign = `POST&${encodeURIComponent('/')}&${encodeURIComponent(canonicalQueryString)}`;
  const hmac = crypto.createHmac('sha1', accessKeySecret + '&');
  const signature = hmac.update(stringToSign).digest('base64');

  const body = new URLSearchParams({ ...params, Signature: signature });

  const response = await fetch('https://dypnsapi.aliyuncs.com/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const raw = await response.text();
  let result: { Code?: string; Model?: { VerifyResult?: string } };
  try {
    result = JSON.parse(raw);
  } catch {
    console.error('[SMS] CheckSmsVerifyCode 返回非 JSON:', raw.slice(0, 500));
    return false;
  }

  if (result.Code !== 'OK') {
    console.error('[SMS] CheckSmsVerifyCode 错误:', result.Code, raw.slice(0, 200));
    return false;
  }

  return result.Model?.VerifyResult === 'PASS';
}

/**
 * 核验短信验证码。
 * - 已配置阿里云：调用 CheckSmsVerifyCode 由阿里云核验
 * - 未配置（开发/测试）：本地比对（固定码 888888）
 */
export async function checkSmsCode(phone: string, code: string, localCode?: string): Promise<boolean> {
  if (!isConfigured()) {
    return code === (localCode ?? '888888');
  }

  return checkViAliCloud(phone, code);
}
