import { WxPay, PaySignUtil, Order } from 'yungouos-pay-node-sdk';

const MCH_ID = process.env.YUNGOUOS_MCH_ID || '';
const PAY_KEY = process.env.YUNGOUOS_PAY_KEY || '';
const NOTIFY_URL = process.env.YUNGOUOS_NOTIFY_URL || '';

function ensureConfig() {
  if (!MCH_ID || !PAY_KEY) {
    throw new Error('YunGouOS 支付未配置，请在 .env 中设置 YUNGOUOS_MCH_ID 和 YUNGOUOS_PAY_KEY');
  }
}

export interface CreateOrderParams {
  outTradeNo: string;
  totalFee: string;
  body: string;
  attach?: string;
}

export async function createNativeOrder(params: CreateOrderParams): Promise<string> {
  ensureConfig();
  const qrUrl = await WxPay.nativePayAsync(
    params.outTradeNo,
    params.totalFee,
    MCH_ID,
    params.body,
    '2',          // type: 2=二维码链接
    null,         // app_id
    params.attach || null,
    NOTIFY_URL,
    null,         // auto
    null,         // auto_node
    null,         // config_no
    null,         // biz_params
    PAY_KEY,
  );
  return qrUrl;
}

export async function createCashierOrder(params: CreateOrderParams & { returnUrl?: string }): Promise<string> {
  ensureConfig();
  const cashierUrl = await WxPay.cashierPayAsync(
    params.outTradeNo,
    params.totalFee,
    MCH_ID,
    params.body,
    null,         // app_id
    params.attach || null,
    NOTIFY_URL,
    params.returnUrl || null,
    null,         // auto
    null,         // auto_node
    null,         // config_no
    null,         // biz_params
    PAY_KEY,
  );
  return cashierUrl;
}

export function verifyNotifySign(params: {
  code: string;
  orderNo: string;
  outTradeNo: string;
  payNo: string;
  money: string;
  mchId: string;
}, sign: string): boolean {
  return PaySignUtil.checkNotifySign(params, sign, PAY_KEY);
}

export async function queryOrder(outTradeNo: string) {
  ensureConfig();
  return Order.getOrderInfoAsync(outTradeNo, MCH_ID, PAY_KEY);
}

/** 解析订单查询结果：已支付时返回平台单号等（SDK 失败时可能为 null） */
export function parseOrderQueryIfPaid(res: unknown): {
  orderNo: string;
  payNo: string;
  money: string;
  attach?: string;
} | null {
  if (res == null || typeof res !== 'object') return null;
  const o = res as Record<string, unknown>;
  if (o.code !== 0) return null;
  let d = o.data;
  if (d == null) return null;
  if (typeof d === 'string') {
    try {
      d = JSON.parse(d);
    } catch {
      return null;
    }
  }
  if (typeof d !== 'object' || d === null) return null;
  const data = d as Record<string, unknown>;
  const state = data.state ?? data.status ?? data.payStatus ?? data.pay_state;
  const stateStr = String(state ?? '').toUpperCase();
  const paid =
    state === 1 ||
    state === '1' ||
    stateStr === 'SUCCESS' ||
    stateStr === 'PAID' ||
    state === true;
  if (!paid) return null;
  const orderNo = String(data.orderNo ?? data.order_no ?? data.orderNum ?? '');
  const payNo = String(data.payNo ?? data.pay_no ?? data.transaction_id ?? data.transactionId ?? '');
  const money = String(data.money ?? data.total_fee ?? data.totalFee ?? '');
  const attach = typeof data.attach === 'string' ? data.attach : undefined;
  return { orderNo, payNo, money, attach };
}
