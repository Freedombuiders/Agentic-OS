import { PageHeader, Page } from '@/components/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { businessI18n } from '@/i18n/business'
import { BmcTab } from './bmc-tab'
import { VpcTab } from './vpc-tab'

export function BusinessPage() {
  const t = businessI18n.useT()
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t('page.title')} description={t('page.desc')} />
      <Page>
        <Tabs defaultValue="bmc">
          <TabsList>
            <TabsTrigger value="bmc">{t('tab.bmc')}</TabsTrigger>
            <TabsTrigger value="vpc">{t('tab.vpc')}</TabsTrigger>
          </TabsList>
          <TabsContent value="bmc" className="mt-3"><BmcTab /></TabsContent>
          <TabsContent value="vpc" className="mt-3"><VpcTab /></TabsContent>
        </Tabs>
      </Page>
    </div>
  )
}
