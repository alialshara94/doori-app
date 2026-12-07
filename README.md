# Doori Pilot

نموذج تجربة: هل يرن هاتف الزبون عندما يضغط الموظف "جاهز"؟

## التشغيل أول مرة (Windows، PowerShell أو Git Bash)

```powershell
corepack enable pnpm        # مرة واحدة. إذا طلب صلاحيات: npm install -g pnpm
pnpm install
docker compose up -d        # postgres + redis (شغّل Docker Desktop أولاً)
copy apps\api\.env.example apps\api\.env
pnpm db:migrate             # ينشئ جدول orders
pnpm dev                    # api على 3000 و web على 5173
```

- صفحة الموظف: http://localhost:5173/staff
- صفحة الزبون: http://localhost:5173/o/<token>
- فحص الخادم: http://localhost:3000/api/health

## الاختبارات

```powershell
pnpm test
```

## الهيكل

| المسار | المحتوى |
| --- | --- |
| `apps/api` | NestJS 12 (ESM) + Prisma 7 (PostgreSQL عبر adapter-pg) + Socket.IO مع Redis، والاختبارات بـ Vitest |
| `apps/web` | React 19 + Vite 8 + TypeScript 7: `/o/:token` للزبون و `/staff` للموظف |
| `brand/tokens.css` | ألوان Doori، تستوردها الواجهة مباشرة |
| `docker-compose.yml` | postgres و redis للتطوير |

## واجهة الـ API الحالية

| الطريقة | المسار | الوظيفة |
| --- | --- | --- |
| POST | `/api/orders` `{ displayNumber }` | إنشاء طلب بتوكن عشوائي (12 حرفاً) |
| GET | `/api/orders/open` | الطلبات غير المستلمة |
| GET | `/api/orders/by-token/:token` | طلب الزبون |
| POST | `/api/orders/:id/ready` | جاهز، ويبث `order:status` عبر Socket.IO |
| POST | `/api/orders/:id/collected` | تم التسليم |
| GET | `/api/config` | الرابط العام الذي يُكتب داخل QR (`PUBLIC_WEB_URL`) |

Socket.IO: الزبون يرسل `order:join { token }`، والموظف يرسل `staff:join`، ويستقبل الاثنان `order:status`.

## الرنين والإشعارات (الأمر 3)

- يحتاج مفاتيح VAPID في `apps/api/.env`. أنشئ زوجاً جديداً بـ `pnpm --filter api vapid` وضعه في `VAPID_PUBLIC_KEY` و `VAPID_PRIVATE_KEY`. لا ترفعه إلى git.
- الزبون يضغط "فعّل التنبيه": يُفتح الصوت، تبقى الشاشة مضاءة، ويُطلب إذن الإشعارات ويُسجَّل اشتراك Web Push.
- عند "جاهز": الصفحة المفتوحة ترن فوراً (WebSocket)، والإشعار يصل بالتوازي (Web Push) حتى لو أُغلقت الصفحة.
- `localhost` يعمل مع Web Push في Chrome للتجربة على الكمبيوتر. للهاتف تحتاج HTTPS (نفق Cloudflare، آخر `PROMPTS.md`).
- الآيفون: الإشعارات لا تصل إلا بعد "إضافة إلى الشاشة الرئيسية".

## الأحداث والإحصاءات (الأمر 5)

- كل ما يحدث لتنبيه الطلب يُسجَّل في جدول `events`: `scanned` و `enabled` و `push_permission` و `push_sent` و `push_shown` (من الـ service worker) و `customer_heard` و `collected`، و `ring_started` (بدأت الصفحة بالرنين). أحداث تيليجرام محجوزة في الجدول للأمر 4.
- صفحة `/stats`: نسبة المسح، نسبة التفعيل، **وصول التنبيه** (الهدف 95%)، رحلة الطلب، والتفصيل حسب الجهاز (آيفون / أندرويد / هواوي / أخرى) والقناة، مع متوسط زمن الوصول. تتحدث كل 10 ثوانٍ.
- تصدير كل الأحداث: زر "تصدير CSV" أو `GET /api/stats/events.csv` (يفتح بالعربي في Excel).
- تعريف "وصل التنبيه": الطلب فعّل صاحبه التنبيه ثم صار جاهزاً، ووصله على الأقل واحد من: إشعار ظهر على الهاتف، أو رنّت الصفحة، أو أجاب "سمعته".

## الحسابات وتعدد الجهات

كل جهة (مقهى/مطعم) لها حساب وروابط وطلبات وإحصاءات معزولة عن غيرها.

- **أول مدير للنظام:** يُنشأ عند تشغيل الـ API من `ADMIN_EMAIL` و `ADMIN_PASSWORD` في `apps/api/.env` (مرة وحدة، ولا تُستبدل كلمة السر بعدها). ضع أيضاً `AUTH_SECRET` طويل وعشوائي.
- **التسجيل مقفول:** الجهة ترسل طلباً من `/request-access`، والمدير يوافق من `/admin` فيُنشأ لها حساب بكلمة سر مؤقتة تظهر مرة وحدة. أو ينشئ المدير الجهة والمستخدم مباشرة من نفس الصفحة.
- **الجهة القديمة:** الطلبات التي كانت قبل هذا التحديث نُقلت للجهة `doori-pilot`. أعطِها مستخدماً من `/admin` (زر "أضف مستخدم").
- **الروابط:** `/login` الدخول، `/v/<slug>/staff` الكاونتر، `/v/<slug>/stats` الإحصاءات، `/v/<slug>/settings` إعدادات المحل (الاسم والشعار ورسالة الترحيب والروابط)، `/o/<token>` صفحة الزبون (تعرض اسم المحل وتفاصيله).
- **النشر على نطاقين مختلفين** (ويب على Vercel والـ API في مكان ثاني): ضع `COOKIE_SAMESITE=none` في الـ API، وسنحتاج `VITE_API_URL` في الويب.

## الفروع والكاشير والاشتراكات

- **تحديث قاعدة موجودة:** `pnpm --filter api exec prisma migrate deploy` ثم `pnpm --filter api exec prisma generate`. كل جهة قديمة تأخذ "الفرع الرئيسي" مع 14 يوم تجربة، وطلباتها تنتقل إليه.
- **الأدوار:** مدير النظام، مدير الجهة، الكاشير (اسم مستخدم + PIN من 6 إلى 8 أرقام، ينشئه مدير الجهة، ويرى كاونتر فرعه فقط). يُسجَّل من أنشأ كل طلب ومن سلّمه.
- **الصفحات:** `/v/<slug>/team` الكاشير والفروع، و `/admin/subscriptions` الأسعار وحالة الفروع وتسجيل الدفعات.
- **الأسعار:** 24,750 د.ع بالشهر للجهة (تشمل الفرع الأول)، و 14,750 لكل فرع إضافي، والسنة بسعر 10 أشهر. قابلة للتعديل من لوحة المدير. الدفع يُسجَّل يدوياً.
- **الانتهاء:** مهلة 7 أيام بعد تاريخ الانتهاء، بعدها يتوقف إنشاء الطلبات الجديدة فقط.
- **البقاء مسجّل:** توكن دخول 15 دقيقة يتجدد تلقائياً بتوكن تحديث لمدة 60 يوم. إيقاف الكاشير يسري خلال 15 دقيقة على الأكثر.

## الرفع على Railway (للعرض)

ملف `Dockerfile` يبني صورة وحدة: الـ API يقدّم الواجهة على نفس الرابط، ويطبّق ترحيلات القاعدة عند كل تشغيل. Redis غير مطلوب لنسخة واحدة.

1. ارفع المستودع على GitHub (خاص). ملفات `.env` مستثناة.
2. في Railway: New Project ثم Deploy from GitHub repo، واختر المستودع. اختر المنطقة EU West.
3. في نفس المشروع: New ثم Database ثم PostgreSQL.
4. في خدمة التطبيق، تبويب Variables، أضف:

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
PUBLIC_WEB_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}
WEB_ORIGIN=https://${{RAILWAY_PUBLIC_DOMAIN}}
TRUST_PROXY=1
AUTH_SECRET=<نص عشوائي طويل>
ADMIN_EMAIL=<إيميلك>
ADMIN_PASSWORD=<10 أحرف على الأقل>
VAPID_PUBLIC_KEY=<من الأمر أدناه>
VAPID_PRIVATE_KEY=<من الأمر أدناه>
VAPID_SUBJECT=mailto:<إيميلك>
```

- `AUTH_SECRET`: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- مفاتيح VAPID: `pnpm --filter api vapid`

5. Settings ثم Networking ثم Generate Domain، وبعدها Redeploy.
6. الفحص: `https://<الرابط>/api/health` ثم `/login`.

### الدخول بكوكل (اختياري)

1. في [Google Cloud](https://console.cloud.google.com/auth/clients): أنشئ مشروعاً، واملأ صفحة Branding (اسم التطبيق وإيميل الدعم).
2. Create client من نوع Web application. في Authorized JavaScript origins أضف رابط Railway (بدون `/` بالآخر)، وللتجربة المحلية `http://localhost` و `http://localhost:5173`.
3. انسخ Client ID وضعه في المتغير `GOOGLE_CLIENT_ID` (في Railway، ومحلياً في `apps/api/.env`).

الزر لا يظهر بدون هذا المتغير. الدخول يتم فقط لحساب موافق عليه بنفس الإيميل (Gmail أو Google Workspace)، وغير ذلك يتحول إلى طلب انضمام بانتظار الموافقة. لا يعمل على عنوان IP محلي. الكاشير يبقى باسم المستخدم و PIN.

للانتقال إلى VPS لاحقاً: نفس الـ `Dockerfile` يشتغل هناك مع PostgreSQL ونفس المتغيرات، خلف HTTPS.
