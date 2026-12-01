// Tạo phiếu khảo sát / buổi phỏng vấn cho khách nếu chưa có (hd, dd của plugin).
import type { GrowthDb, useGrowthActions } from '../../growth-api'
import { SURVEY_SECTIONS_DEFAULT, SURVEY_TEMPLATE_NAME } from '../../domain/surveys-data'
import { emptyInterviewParts } from '../../domain/surveys'

type Act = ReturnType<typeof useGrowthActions>

export async function ensureSurvey(db: GrowthDb, act: Act, cid: string) {
  const tpl =
    db.list('surveyTemplate').find((t) => t.name === SURVEY_TEMPLATE_NAME && t.version === 1) ??
    (await act.create('surveyTemplate', { name: SURVEY_TEMPLATE_NAME, version: 1, sections: SURVEY_SECTIONS_DEFAULT, serviceLine: 'nha-vuon-1-2-tang' }, { origin: 'system', summary: 'Tạo mẫu khảo sát mặc định' }))
  const existing = db.list('surveyResponse').find((r) => r.customerId === cid && r.templateId === tpl.id)
  if (existing) return existing
  const r = await act.create('surveyResponse', { customerId: cid, templateId: tpl.id, templateVersion: tpl.version, answers: {}, status: 'nhap' }, { summary: `Tạo phiếu khảo sát cho ${cid}` })
  await act.patch('customer', cid, { surveyStatus: 'dang-thuc-hien' })
  return r
}

export async function ensureInterview(db: GrowthDb, act: Act, cid: string) {
  const existing = db.list('interview').find((r) => r.customerId === cid && r.status !== 'hoan-thanh')
  if (existing) return existing
  const r = await act.create('interview', { customerId: cid, parts: emptyInterviewParts(), interviewer: db.settings.userName }, { summary: `Tạo buổi phỏng vấn cho ${cid}` })
  await act.patch('customer', cid, { interviewStatus: 'dang-thuc-hien' })
  return r
}
