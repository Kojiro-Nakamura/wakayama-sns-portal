import PortalClient from '@/components/PortalClient';
import { isServerRequestAuthenticated } from '@/lib/auth';
import { getOfficials, getPosts } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [officials, posts, isAdmin] = await Promise.all([
    getOfficials(),
    getPosts(),
    isServerRequestAuthenticated(),
  ]);
  return (
    <PortalClient
      initialOfficials={officials}
      initialPosts={posts}
      isAdmin={isAdmin}
    />
  );
}
