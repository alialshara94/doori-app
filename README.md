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
