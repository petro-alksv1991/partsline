import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';

// Server-only Admin landing: checks cookie and redirects accordingly.
export default async function AdminHome() {
  const session = await getServerSession();
  
  if (!session) {
    redirect('/admin/login');
  }

  redirect('/admin/sales');
}
