'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import logger from '@/lib/logger'
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth'
import { HandleError } from '@/utils/common/handle-error.utils'
import { StatusAction } from '@/utils/common/status-action.utils'
import {
  parseSchemeCarYear,
  schemeCarSchema,
  type SchemeCarFormValues,
} from '@/validators/scheme-car.schema'

export async function createSchemeCar(data: SchemeCarFormValues) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  const parsed = schemeCarSchema.safeParse(data)
  if (!parsed.success) {
    const message = parsed.error.issues.map((issue) => issue.message).join(', ')
    logger.warn({ message }, 'createSchemeCar validation failed')
    return StatusAction.error(message)
  }

  try {
    await prisma.schemeCar.create({
      data: {
        brand: parsed.data.brand,
        mfrId: parsed.data.mfrId,
        model: parsed.data.model,
        modelSeriesId: parsed.data.modelSeriesId,
        year: parseSchemeCarYear(parsed.data.year),
        engineCode: parsed.data.engineCode,
      },
    })

    revalidatePath('/admin/schemes')
    return StatusAction.success('Авто додано')
  } catch (error) {
    logger.error(
      {
        name: error instanceof Error ? error.name : typeof error,
        message: error instanceof Error ? error.message : String(error),
      },
      'createSchemeCar failed',
    )
    return StatusAction.error(HandleError.handlePrismaError(error).message)
  }
}
