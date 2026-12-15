# Chuẩn bị ảnh thật chính chủ (không vẽ lại): cắt/thu nhỏ từ src/dl → hf/assets/shot, hf/assets/logo
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
import os, shutil
D='src/dl'; S='hf/assets/shot'; LG='hf/assets/logo'
def o(n): return Image.open(f'{D}/{n}').convert('RGB')
def save(im,p,maxw=1600):
    if im.width>maxw: im=im.resize((maxw,round(im.height*maxw/im.width)),Image.LANCZOS)
    im.save(p)
for k in [9,10,11,12,13,14,16,19]:
    save(o(f'muse-googleplay-screenshot-{k:02d}.jpg').crop((380,230,2200,1440)),f'{S}/play-{k:02d}.png')
save(o('muse-googleplay-screenshot-09.jpg').crop((380,230,2200,1440)).crop((40,110,500,560)),f'{S}/sidebar.png',800)
for n,o2 in [('newsroom_introducing-muse_social-share.jpg','launch'),('newsroom_jolly-surfer_australia.png','jolly-au'),('newsroom_muse-16x9-singapore.png','jolly-sg'),
             ('newsroom_muse-uk-england.png','jolly-uk'),('newsroom_muse-connectors_16x9.jpg','connectors'),('newsroom_spaces_social-share.png','spaces'),
             ('muse-blog-howwedesigned_status.png','status'),('muse-blog-howwedesigned_checkout.png','checkout'),('muse-blog-howwedesigned_goals.png','goals'),
             ('muse-blog-howwedesigned_ideas.png','ideas'),('muse-blog-howwedesigned_veda.png','veda'),('muse-ai_og-image_jolly-headphones-laptop.jpg','jolly-laptop'),
             ('newsroom_muse-small-business_social-share.png','smb')]:
    save(o(n),f'{S}/{o2}.png')
# Jolly tròn (cắt từ ảnh chính chủ muse.ai og-image, không vẽ lại)
save(o('muse-ai_og-image_jolly-headphones-laptop.jpg').crop((40,20,560,540)),f'{S}/jolly-face.png',520)
for n,t in [('muse-app-icon_appstore_1024.png','muse-icon.png'),('icon_messenger_appstore_1024.png','messenger.png'),('logo_instagram_glyph_gradient.png','instagram.png'),
            ('logo_facebook_primary.png','facebook.png'),('logo_whatsapp_glyph_green.png','whatsapp.png'),('logo_threads_black.png','threads.png'),
            ('icon_google-calendar_2020q4_512.png','calendar.png'),('icon_google-play_512.png','google-play.png'),('icon_app-store_apple-developer.png','app-store.png'),('logo_meta_lockup_positive.png','meta.png')]:
    im=Image.open(f'{D}/{n}').convert('RGBA'); im.thumbnail((600,600)) if 'meta' not in t else im.thumbnail((900,900)); im.save(f'{LG}/{t}')
for n,t in [('muse-logo_wordmark_muse-ai.svg','muse-mark.svg'),('logo_meta_lockup_positive.svg','meta.svg')]: shutil.copy(f'{D}/{n}',f'{LG}/{t}')
print(sorted(os.listdir(S)),sorted(os.listdir(LG)))
