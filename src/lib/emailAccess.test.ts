import { describe, it, expect } from 'vitest';
import { isEmailRecipientAllowed } from './emailAccess';

describe('isEmailRecipientAllowed', () => {
  it('未設定白名單時全部關閉', () => {
    expect(isEmailRecipientAllowed('a@x.com', {})).toBe(false);
    expect(isEmailRecipientAllowed('a@x.com', { EMAIL_ALLOWED_RECIPIENTS: '' })).toBe(false);
  });

  it('只允許名單內的地址(不分大小寫、容許空白)', () => {
    const env = { EMAIL_ALLOWED_RECIPIENTS: ' Me@X.com , b@y.com' };
    expect(isEmailRecipientAllowed('me@x.com', env)).toBe(true);
    expect(isEmailRecipientAllowed('B@Y.COM', env)).toBe(true);
    expect(isEmailRecipientAllowed('other@x.com', env)).toBe(false);
    expect(isEmailRecipientAllowed(null, env)).toBe(false);
  });
});
