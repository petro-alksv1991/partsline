'use server'
import { authOptions } from '@/lib/auth';
import {Role} from '@prisma/client'
import { getServerSession } from 'next-auth';

export async function getUserRoleFromSession(): Promise<Role> {
    const session = await getServerSession(authOptions);

    return session?.user?.role 
}
