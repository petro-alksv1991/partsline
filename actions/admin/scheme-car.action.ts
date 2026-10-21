'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import logger from '@/lib/logger'
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth'
import { HandleError } from '@/utils/common/handle-error.utils'
import { StatusAction } from '@/utils/common/status-action.utils'
import { PAGE_SIZE } from '@/utils/app-constants'
import { deleteSchemeImages } from '@/lib/scheme-image'
import {
  formatSchemeCarYear,
  parseSchemeCarYear,
  schemeCarSchema,
  type SchemeCarFormValues,
} from '@/validators/scheme-car.schema'

export type SchemeListItem = {
  id: number
  imageUrl: string
  category: { name: string; parentName: string | null } | null
}

export type SchemeCarListItem = SchemeCarFormValues & {
  id: number
  schemes: SchemeListItem[]
}

export type SchemeCarsData = {
  cars: SchemeCarListItem[]
  total: number
  totalPages: number
  pageSize: number
}

const schemeListSelect = {
  id: true,
  imageUrl: true,
  category: {
    select: {
      name: true,
      parent: { select: { name: true } },
    },
  },
} as const

function toListItem(car: {
  id: number
  brand: string
  mfrId: number | null
  model: string
  modelSeriesId: number | null
  year: number
  engineCode: string
  schemes: {
    id: number
    imageUrl: string
    category: { name: string; parent: { name: string } | null } | null
  }[]
}): SchemeCarListItem {
  return {
    id: car.id,
    brand: car.brand,
    mfrId: car.mfrId,
    model: car.model,
    modelSeriesId: car.modelSeriesId,
    year: formatSchemeCarYear(car.year),
    engineCode: car.engineCode,
    schemes: car.schemes.map((scheme) => ({
      id: scheme.id,
      imageUrl: scheme.imageUrl,
      category: scheme.category
        ? { name: scheme.category.name, parentName: scheme.category.parent?.name ?? null }
        : null,
    })),
  }
}

export async function getSchemeCars(page: number): Promise<SchemeCarsData> {
  const safePage = Math.max(1, page || 1)
  const log = logger.child({ action: 'getSchemeCars' })
  log.info({ params: { page: safePage } }, 'Fetch scheme cars')

  const [cars, total] = await Promise.all([
    prisma.schemeCar.findMany({
      orderBy: { createdAt: 'desc' },
      skip: (safePage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        schemes: {
          orderBy: { createdAt: 'asc' },
          select: schemeListSelect,
        },
      },
    }),
    prisma.schemeCar.count(),
  ])

  log.info({ result: { total, page: safePage } }, 'Scheme cars fetched')

  return {
    cars: cars.map(toListItem),
    total,
    totalPages: Math.ceil(total / PAGE_SIZE),
    pageSize: PAGE_SIZE,
  }
}

export async function getSchemeCarById(id: number): Promise<SchemeCarListItem | null> {
  if (!Number.isInteger(id) || id <= 0) return null

  const car = await prisma.schemeCar.findUnique({
    where: { id },
    include: {
      schemes: {
        orderBy: { createdAt: 'asc' },
        select: schemeListSelect,
      },
    },
  })

  return car ? toListItem(car) : null
}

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

export async function updateSchemeCar(id: number, data: SchemeCarFormValues) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  const parsed = schemeCarSchema.safeParse(data)
  if (!parsed.success) {
    const message = parsed.error.issues.map((issue) => issue.message).join(', ')
    logger.warn({ message, id }, 'updateSchemeCar validation failed')
    return StatusAction.error(message)
  }

  try {
    await prisma.schemeCar.update({
      where: { id },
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
    return StatusAction.success('Авто оновлено')
  } catch (error) {
    logger.error(
      {
        id,
        name: error instanceof Error ? error.name : typeof error,
        message: error instanceof Error ? error.message : String(error),
      },
      'updateSchemeCar failed',
    )
    return StatusAction.error(HandleError.handlePrismaError(error).message)
  }
}

export async function deleteSchemeCar(id: number) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  try {
    const car = await prisma.schemeCar.findUnique({
      where: { id },
      select: { schemes: { select: { imageUrl: true } } },
    })
    if (!car) return StatusAction.error('Авто не знайдено')

    await prisma.schemeCar.delete({ where: { id } })
    await deleteSchemeImages(car.schemes.map((scheme) => scheme.imageUrl))
    revalidatePath('/admin/schemes')
    return StatusAction.success('Авто видалено')
  } catch (error) {
    logger.error(
      {
        id,
        name: error instanceof Error ? error.name : typeof error,
        message: error instanceof Error ? error.message : String(error),
      },
      'deleteSchemeCar failed',
    )
    return StatusAction.error(HandleError.handlePrismaError(error).message)
  }
}
