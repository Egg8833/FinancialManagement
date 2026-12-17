import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import type { Adapter } from 'next-auth/adapters';
import { getDb } from './db/client';
import { users, accounts } from './db/schema';
import { isEmailRecipientAllowed } from './lib/emailAccess';

const baseAdapter = DrizzleAdapter(getDb(), { usersTable: users, accountsTable: accounts });

/**
 * 本站只用 Google 登入辨識身分,不會代替使用者呼叫 Google API,
 * 所以不保存 OAuth token,降低資料庫外洩時的衝擊。
 */
const adapter: Adapter = {
  ...baseAdapter,
  linkAccount: (account) => baseAdapter.linkAccount!({
    ...account,
    access_token: undefined,
    refresh_token: undefined,
    id_token: undefined,
  }),
};

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter,
  // 財務資料:登入有效期縮短為 7 天(預設 30 天);有在使用時每天自動延長,不會常被登出
  session: { strategy: 'jwt', maxAge: 7 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
  // 每次登入都讓 Google 顯示「選擇帳戶」,登出後才能換別的帳號(否則 Google 會自動沿用上次的帳號)
  providers: [Google({ authorization: { params: { prompt: 'select_account' } } })],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.id = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id as string;
      // Email 功能僅開放白名單;前端據此決定是否顯示相關功能與說明
      (session.user as { emailEnabled?: boolean }).emailEnabled = isEmailRecipientAllowed(session.user.email);
      return session;
    },
  },
});
