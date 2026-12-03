import type { ComponentType } from 'react'
import {
  siElevenlabs, siFacebook, siMessenger, siObsidian, siShopee, siSqlite, siZalo, siGmail, siGoogleads, siGoogledocs, siGooglesheets, siInstagram, siMeta, siNotion,
  siShopify, siTelegram, siTiktok, siTrustpilot, siYoutube, siZapier,
  siGooglecalendar, siGooglemaps, siQuickbooks, siStripe, siHubspot, siCalendly, siAirtable, siWhatsapp, siBookingdotcom, siAirbnb, siTripadvisor,
  siYelp, siUbereats, siGrab, siZoom, siXero, siSquare, siZillow, siWoocommerce, siMailchimp, siIntercom, siZendesk, siGooglemeet, siGoogledrive,
  siLinear, siAsana, siTrello, siClickup, siDiscord, siPaypal, siVisa, siGoogleanalytics, siGoogle, siWix, siWordpress, siFigma, siClaude,
  siPinterest, siX, siThreads, siReddit, siSpotify, siSubstack, siGumroad, siUdemy, siGoogleclassroom, siTypeform, siGoogleforms, siDropbox,
  siUps, siFedex, siDhl, siEbay, siEtsy, siAlibabadotcom, siAliexpress, siFoodpanda, siDoordash, siLine, siViber, siWechat, siGithub,
  siPostgresql, siN8n, siMake, siZoho, siOdoo, siGusto, siIndeed, siUpwork, siFiverr, siVimeo, siLoom, siTesla, siToyota, siHonda, siHyundai,
  siKia, siFord, siTrulia, siGooglesearchconsole,
} from 'simple-icons'
import {
  AlertTriangle, BarChart3, Box, Check, Clapperboard, Globe, Link2, Mic, Pause, ShoppingCart, Sparkles, Star, TrendingUp,
  User, Workflow, Phone, Calendar, Mail, FileText, Car, Home, GraduationCap, ChefHat, Dumbbell, BedDouble, Scale, Hammer, Camera, Headset,
  Wallet, Receipt, Truck, MapPin, Shield, Heart, Stethoscope, Smile, Scissors, Building2, Briefcase, Gavel, Plane, Coffee, Megaphone, QrCode,
  Bell, Clock, Users, MessageCircle, Video, Landmark, Package, Utensils, Baby, PawPrint, Pill, Wrench, Database, Search, Bot,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import slackLogo from './logos/slack.svg'
import amazonLogo from './logos/amazon.svg'
import capcutLogo from './logos/capcut.png'
import lazadaLogo from './logos/lazada.png'
import misaLogo from './logos/misa.png'
import kiotvietLogo from './logos/kiotviet.png'
import ghnLogo from './logos/ghn.png'
import momoLogo from './logos/momo.png'
import vnpayLogo from './logos/vnpay.png'
import agodaLogo from './logos/agoda.png'
import apolloLogo from './logos/apollo.svg'
import arcadsLogo from './logos/arcads.png'
import batdongsanLogo from './logos/batdongsan.png'
import begoLogo from './logos/bego.png'
import canvaLogo from './logos/canva.png'
import chototLogo from './logos/chotot.png'
import clayLogo from './logos/clay.png'
import clioLogo from './logos/clio.png'
import docusignLogo from './logos/docusign.png'
import excelLogo from './logos/excel.svg'
import freshaLogo from './logos/fresha.png'
import gbpLogo from './logos/gbp.png'
import ghtkLogo from './logos/ghtk.png'
import heygenLogo from './logos/heygen.png'
import higgsfieldLogo from './logos/higgsfield.png'
import instantlyLogo from './logos/instantly.png'
import klaviyoLogo from './logos/klaviyo.png'
import linkedinLogo from './logos/linkedin.svg'
import midjourneyLogo from './logos/midjourney.png'
import mindbodyLogo from './logos/mindbody.svg'
import openaiLogo from './logos/openai.svg'
import opentableLogo from './logos/opentable.png'
import outlookLogo from './logos/outlook.svg'
import pipedriveLogo from './logos/pipedrive.png'
import runwayLogo from './logos/runway.png'
import salesforceLogo from './logos/salesforce.svg'
import sapoLogo from './logos/sapo.png'
import semrushLogo from './logos/semrush.png'
import teamsLogo from './logos/teams.svg'
import tikiLogo from './logos/tiki.png'
import toastLogo from './logos/toast.svg'
import travelokaLogo from './logos/traveloka.png'
import twilioLogo from './logos/twilio.png'
import vapiLogo from './logos/vapi.svg'
import vietqrLogo from './logos/vietqr.png'
import viettelpostLogo from './logos/viettelpost.png'

type SI = { path: string; hex: string; title: string }

// name -> real brand logo (simple-icons, CC0 paths + official colours)
const BRAND_ICONS: Record<string, SI> = {
  tiktok: siTiktok, gads: siGoogleads, insta: siInstagram, shopify: siShopify, meta: siMeta, youtube: siYoutube,
  notion: siNotion, tg: siTelegram, sheet: siGooglesheets, doc: siGoogledocs, eleven: siElevenlabs, zap: siZapier,
  review: siTrustpilot, facebook: siFacebook, gmail: siGmail, zalo: siZalo, messenger: siMessenger, shopee: siShopee,
  obsidian: siObsidian, sqlite: siSqlite,
  gcal: siGooglecalendar, gmaps: siGooglemaps, quickbooks: siQuickbooks, stripe: siStripe, hubspot: siHubspot, calendly: siCalendly,
  airtable: siAirtable, whatsapp: siWhatsapp, booking: siBookingdotcom, airbnb: siAirbnb, tripadvisor: siTripadvisor, yelp: siYelp,
  ubereats: siUbereats, grab: siGrab, zoom: siZoom, xero: siXero, square: siSquare, zillow: siZillow, woo: siWoocommerce, mailchimp: siMailchimp,
  intercom: siIntercom, zendesk: siZendesk, gmeet: siGooglemeet, gdrive: siGoogledrive, linear: siLinear, asana: siAsana, trello: siTrello,
  clickup: siClickup, discord: siDiscord, paypal: siPaypal, visa: siVisa, ganalytics: siGoogleanalytics, google: siGoogle, wix: siWix,
  wordpress: siWordpress, figma: siFigma, claude: siClaude, pinterest: siPinterest, x: siX, threads: siThreads, reddit: siReddit,
  spotify: siSpotify, substack: siSubstack, gumroad: siGumroad, udemy: siUdemy, gclassroom: siGoogleclassroom, typeform: siTypeform,
  gforms: siGoogleforms, dropbox: siDropbox, ups: siUps, fedex: siFedex, dhl: siDhl, ebay: siEbay, etsy: siEtsy, alibaba: siAlibabadotcom,
  aliexpress: siAliexpress, foodpanda: siFoodpanda, doordash: siDoordash, line: siLine, viber: siViber, wechat: siWechat, github: siGithub,
  postgres: siPostgresql, n8n: siN8n, make: siMake, zoho: siZoho, odoo: siOdoo, gusto: siGusto, indeed: siIndeed, upwork: siUpwork,
  fiverr: siFiverr, vimeo: siVimeo, loom: siLoom, tesla: siTesla, toyota: siToyota, honda: siHonda, hyundai: siHyundai, kia: siKia,
  ford: siFord, trulia: siTrulia, gsearch: siGooglesearchconsole,
}

// Logo thật lấy từ nguồn chính thức (Wikimedia Commons: Slack, Amazon; favicon/apple-touch-icon của chính website: CapCut, Lazada, MISA, KiotViet, GHN, MoMo, VNPAY và các thương hiệu thêm sau; Wikimedia Commons: Salesforce, Excel, Teams, Outlook, LinkedIn, Toast) — simple-icons không có.
const IMG_LOGOS: Record<string, { src: string; dark?: boolean }> = {
  slack: { src: slackLogo }, amazon: { src: amazonLogo }, capcut: { src: capcutLogo },
  lazada: { src: lazadaLogo }, misa: { src: misaLogo }, kiotviet: { src: kiotvietLogo }, ghn: { src: ghnLogo },
  momo: { src: momoLogo }, vnpay: { src: vnpayLogo },
  agoda: { src: agodaLogo }, apollo: { src: apolloLogo }, arcads: { src: arcadsLogo }, batdongsan: { src: batdongsanLogo },
  bego: { src: begoLogo }, canva: { src: canvaLogo }, chotot: { src: chototLogo }, clay: { src: clayLogo },
  clio: { src: clioLogo }, docusign: { src: docusignLogo }, excel: { src: excelLogo }, fresha: { src: freshaLogo },
  gbp: { src: gbpLogo }, ghtk: { src: ghtkLogo }, heygen: { src: heygenLogo }, higgsfield: { src: higgsfieldLogo },
  instantly: { src: instantlyLogo }, klaviyo: { src: klaviyoLogo }, linkedin: { src: linkedinLogo }, midjourney: { src: midjourneyLogo },
  mindbody: { src: mindbodyLogo }, openai: { src: openaiLogo, dark: true }, opentable: { src: opentableLogo }, outlook: { src: outlookLogo },
  pipedrive: { src: pipedriveLogo }, runway: { src: runwayLogo }, salesforce: { src: salesforceLogo }, sapo: { src: sapoLogo },
  semrush: { src: semrushLogo }, teams: { src: teamsLogo }, tiki: { src: tikiLogo }, toast: { src: toastLogo },
  traveloka: { src: travelokaLogo }, twilio: { src: twilioLogo }, vapi: { src: vapiLogo }, vietqr: { src: vietqrLogo },
  viettelpost: { src: viettelpostLogo },
}

// Chưa xác định được thương hiệu: dùng icon trung tính.
export const MISSING_BRAND_LOGOS = ['mono (unidentified "m" brand)', 'haravan (only a 16px favicon)', 'shopeefood (no usable icon)']

// Neutral lucide fallbacks (also used for generic, non-brand concepts)
const FALLBACK: Record<string, ComponentType<{ className?: string; strokeWidth?: number }>> = {
  haravan: ShoppingCart, shopeefood: Utensils,
  capcut: Clapperboard, slack: Workflow, amazon: ShoppingCart, mono: Workflow, tick: Check, star: Star, bars: BarChart3,
  mic: Mic, user: User, spark: Sparkles, trend: TrendingUp, link: Link2, cart: ShoppingCart, film: Clapperboard,
  alert: AlertTriangle, globe: Globe, pause: Pause, box: Box,
  phone: Phone, calendar: Calendar, mail: Mail, file: FileText, car: Car, home: Home, school: GraduationCap, chef: ChefHat, gym: Dumbbell,
  bed: BedDouble, scale: Scale, hammer: Hammer, camera: Camera, headset: Headset, wallet: Wallet, receipt: Receipt, truck: Truck, pin: MapPin,
  shield: Shield, heart: Heart, doctor: Stethoscope, smile: Smile, scissors: Scissors, building: Building2, briefcase: Briefcase, gavel: Gavel,
  plane: Plane, coffee: Coffee, megaphone: Megaphone, qr: QrCode, bell: Bell, clock: Clock, users: Users, chat: MessageCircle, video: Video,
  bank: Landmark, package: Package, food: Utensils, baby: Baby, paw: PawPrint, pill: Pill, wrench: Wrench, db: Database, search: Search, bot: Bot,
}

/** Every key Logo() can draw, for template authors. */
export const LOGO_KEYS = () => [...Object.keys(BRAND_ICONS), ...Object.keys(IMG_LOGOS), ...Object.keys(FALLBACK)]

function isDark(hex: string) {
  const n = parseInt(hex, 16)
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 60
}

export function Logo({ k, size = 18 }: { k: string; size?: number }) {
  const icon = BRAND_ICONS[k]
  const img = IMG_LOGOS[k]
  const box = 'flex flex-none items-center justify-center rounded-[5px] ring-1 ring-black/10 dark:ring-white/20'
  if (icon) {
    const dark = isDark(icon.hex)
    return (
      <span className={cn(box, dark ? 'bg-[#111]' : 'bg-white')} style={{ width: size, height: size }} title={k}>
        <svg viewBox="0 0 24 24" width={size * 0.66} height={size * 0.66} aria-hidden>
          <path d={icon.path} fill={dark ? '#fff' : '#' + icon.hex} />
        </svg>
      </span>
    )
  }
  if (img) {
    return (
      <span className={cn(box, 'bg-white')} style={{ width: size, height: size }} title={k}>
        <img src={img.src} alt="" aria-hidden width={size * 0.7} height={size * 0.7} className="object-contain" />
      </span>
    )
  }
  const Icon = FALLBACK[k] ?? Globe
  return (
    <span className={cn(box, 'bg-muted text-muted-foreground')} style={{ width: size, height: size }} title={k}>
      <Icon className="" strokeWidth={2.2} {...({ style: { width: size * 0.62, height: size * 0.62 } } as object)} />
    </span>
  )
}

const IMG_LABEL: Record<string, string> = {
  bego: 'be', gbp: 'Google Business Profile', teams: 'Microsoft Teams', excel: 'Microsoft Excel', outlook: 'Microsoft Outlook',
  vietqr: 'VietQR', ghtk: 'GHTK', ghn: 'GHN', viettelpost: 'Viettel Post', batdongsan: 'Batdongsan.com.vn', chotot: 'Chợ Tốt', kiotviet: 'KiotViet',
  misa: 'MISA', momo: 'MoMo', vnpay: 'VNPAY', shopeefood: 'ShopeeFood', openai: 'OpenAI', heygen: 'HeyGen', capcut: 'CapCut', linkedin: 'LinkedIn',
}

/** Tên hiển thị của một logo key (dùng trong thẻ hover). Key chung chung (user, spark…) trả null. */
export function logoLabel(k: string): string | null {
  if (BRAND_ICONS[k]) return BRAND_ICONS[k].title
  if (IMG_LOGOS[k]) return IMG_LABEL[k] ?? k.charAt(0).toUpperCase() + k.slice(1)
  return null
}
