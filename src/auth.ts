import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import type { Adapter } from 'next-auth/adapters';
import { getDb } from './db/client';
import { users, accounts } from './db/schema';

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
  session: { strategy: 'jwt' },
  providers: [Google],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.id = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id as string;
      return session;
    },
  },
});
