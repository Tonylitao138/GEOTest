const FETCH_TIMEOUT_MS = 20000;

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
  'Accept-Encoding': 'gzip, deflate, br',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache',
  'Sec-Ch-Ua': '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
  'Sec-Ch-Ua-Mobile': '?0',
  'Sec-Ch-Ua-Platform': '"Windows"',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
};

// 已知强反爬平台提示
const ANTI_CRAWL_HOSTS: Record<string, string> = {
  'zhuanlan.zhihu.com': '知乎专栏',
  'www.zhihu.com': '知乎',
  'mp.weixin.qq.com': '微信公众号',
  'www.xiaohongshu.com': '小红书',
  'xhslink.com': '小红书',
  'www.toutiao.com': '今日头条',
  'mp.toutiao.com': '今日头条',
  'baijiahao.baidu.com': '百家号',
  'www.douyin.com': '抖音',
};

export interface FetchedContent {
  title: string;
  text: string;
  headings: HeadingNode[];
  wordCount: number;
  url?: string;
}

export interface HeadingNode {
  level: number;   // 1=H1, 2=H2, 3=H3
  text: string;
  children: HeadingNode[];
}

/**
 * 从 URL 抓取页面并提取标题+正文，超时 15s
 */
export async function fetchFromUrl(url: string): Promise<FetchedContent> {
  // 检查已知强反爬平台，提前给出友好提示
  try {
    const host = new URL(url).hostname;
    const platformName = ANTI_CRAWL_HOSTS[host];
    if (platformName) {
      throw new Error(`${platformName}禁止服务器直接抓取，请将文章内容复制后使用「文本分析」功能`);
    }
  } catch (e: any) {
    if (e.message.includes('禁止')) throw e;
    throw new Error('URL 格式无效，请输入完整的网址（包含 http:// 或 https://）');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let html: string;
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: BROWSER_HEADERS,
      redirect: 'follow',
    });
    if (resp.status === 403) {
      throw new Error('目标网站拒绝访问（403），该网站可能禁止服务器抓取，请将文章内容复制后使用「文本分析」功能');
    }
    if (resp.status === 404) {
      throw new Error('页面不存在（404），请确认链接是否正确');
    }
    if (!resp.ok) {
      throw new Error(`网站返回错误（HTTP ${resp.status}），请稍后重试或使用「文本分析」功能`);
    }
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      throw new Error('该链接不是网页（非 HTML 内容），请输入文章页面地址');
    }
    html = await resp.text();
  } catch (e: any) {
    if (e.name === 'AbortError') {
      throw new Error('抓取超时（20秒），请检查链接是否可以正常访问，或使用「文本分析」功能');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }

  return extractFromHtml(html, url);
}

/**
 * 从 HTML 字符串提取内容
 */
export function extractFromHtml(html: string, url?: string): FetchedContent {
  // 提取 <title>
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const ogTitle = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
  let title = ogTitle?.[1] || titleMatch?.[1] || '';
  title = decodeHtmlEntities(title.trim());

  // 去除 script / style / nav / footer / header / aside 等噪音标签
  let body = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // 提取正文区域（优先 article/main/[class*=content]）
  const articleMatch = body.match(/<article[\s\S]*?<\/article>/i)
    || body.match(/<main[\s\S]*?<\/main>/i)
    || body.match(/<div[^>]+class="[^"]*(?:post|entry|article|content|markdown)[^"]*"[^>]*>([\s\S]*?)<\/div>/i);

  const workHtml = articleMatch ? articleMatch[0] : body;

  // 提取标题节点
  const headings = extractHeadings(workHtml);

  // 将 HTML 转为纯文本
  const text = htmlToText(workHtml);
  const wordCount = text.replace(/\s+/g, '').length;

  return { title, text, headings, wordCount, url };
}

/**
 * 从 Markdown 文本解析标题层级树
 */
export function extractHeadingsFromMarkdown(md: string): HeadingNode[] {
  const lines = md.split('\n');
  const flat: { level: number; text: string }[] = [];
  for (const line of lines) {
    const m = line.match(/^(#{1,6})\s+(.+)/);
    if (m) flat.push({ level: m[1].length, text: m[2].trim() });
  }
  return buildTree(flat);
}

// ===== 内部工具 =====

function extractHeadings(html: string): HeadingNode[] {
  const flat: { level: number; text: string }[] = [];
  const re = /<h([1-6])[^>]*>([\s\S]*?)<\/h[1-6]>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    flat.push({ level: Number(m[1]), text: stripTags(m[2]).trim() });
  }
  return buildTree(flat);
}

function buildTree(flat: { level: number; text: string }[]): HeadingNode[] {
  const root: HeadingNode[] = [];
  const stack: HeadingNode[] = [];

  for (const item of flat) {
    const node: HeadingNode = { level: item.level, text: item.text, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].level >= node.level) {
      stack.pop();
    }
    if (stack.length === 0) {
      root.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }

  return root;
}

function htmlToText(html: string): string {
  return stripTags(html)
    .replace(/&nbsp;/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ');
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&nbsp;/g, ' ');
}
