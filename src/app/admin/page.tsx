import AdminClient from '@/components/AdminClient';
import AdminLoginForm from '@/components/AdminLoginForm';
import { isAdminAuthConfigured, isServerRequestAuthenticated } from '@/lib/auth';
import { getOfficials, getPosts } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const authenticated = await isServerRequestAuthenticated();
  if (!authenticated) {
    return <AdminLoginForm authConfigured={isAdminAuthConfigured()} />;
  }

  const [officials, posts] = await Promise.all([getOfficials(), getPosts()]);
  return <AdminClient initialOfficials={officials} initialPosts={posts} />;
}
