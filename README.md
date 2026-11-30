# One Million Dots

Карта мира, где люди за $1 ставят точку со своим именем за свою страну. Рейтинг стран, «до соседа N точек», карточка для соцсетей.
Этап: **тест спроса** — оплата через paypal.me, подтверждение вручную.

## Что где

| Путь | Что это |
|---|---|
| `docs/` | Сайт (GitHub Pages публикует эту папку) |
| `docs/index.html`, `docs/app.js` | Карта, заказ, оплата |
| `docs/admin.html`, `docs/admin.js` | Ваша страница подтверждения заказов |
| `docs/terms.html` | Условия и возвраты |
| `docs/config.js` | **Настройки: Supabase, paypal.me, почта** |
| `docs/shared.js`, `docs/styles.css` | Общий код и стили |
| `supabase/schema.sql` | База: таблицы, доступ, функции |
| `index.html` (в корне) | Старый демо-прототип с выдуманными цифрами, на сайт не идёт |

Пока в `config.js` пусто, сайт работает в **тестовом режиме**: заказы живут только в вашем браузере, ничего не списывается.

## Как запустить (один раз)

### 1. PayPal.me
paypal.com → PayPal.me → создать ссылку. **Имя нельзя будет поменять**, до 20 символов, латиница и цифры.

### 2. Supabase
1. supabase.com → New project (отдельный, не Lumis). Регион — Frankfurt (ближе всего).
2. **SQL Editor** → New query → вставить весь `supabase/schema.sql` → Run.
3. **Authentication → Users → Add user**: ваш email + пароль, галочка Auto Confirm.
4. Снова SQL Editor, выполнить (подставив email):
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'ВАШ_EMAIL';
   ```
5. **Authentication → Sign In / Providers → выключить «Allow new users to sign up»** — чтобы никто другой не завёл аккаунт.
6. **Project Settings → API**: скопировать *Project URL* и *publishable / anon* ключ.
   Ключ `secret` / `service_role` **никуда не вставлять**.

### 3. config.js
Вписать в `docs/config.js`: `supabaseUrl`, `supabaseAnonKey`, `paypalMe`, `contactEmail`.
Публичный ключ виден всем в коде страницы — это нормально, защиту даёт `schema.sql`.

### 4. GitHub Pages
1. Новый репозиторий на GitHub, залить проект.
2. Settings → Pages → Deploy from a branch → `main` / `/docs`.
3. Сайт: `https://ВАШ_ЛОГИН.github.io/РЕПОЗИТОРИЙ/`, админка — `.../admin.html`.

## Как подтверждать заказы
1. Пришёл платёж в PayPal → в комментарии код `MD-XXXXX`.
2. Открыть `admin.html` → найти код → сверить сумму → **Confirm**. Точка появляется у всех (сайт обновляется раз в 30 секунд).
3. Нет кода или имя недопустимое → **Reject** и вернуть деньги в PayPal.
4. Платёж «Friends & Family» за товар — вернуть и попросить оплатить как Goods & Services (иначе нарушаются правила PayPal).

## Ограничения теста
- Подтверждение ручное: нормально до сотен заказов в день, дальше нужен PayPal Checkout на бизнес-аккаунте (ИП).
- Бесплатный Supabase ставит проект на паузу после ~7 дней без запросов — при живом трафике не страшно.
- Защита от спама грубая: не больше 300 новых заявок за 10 минут на весь сайт. Неоплаченные заявки на карте не видны.
- Фильтр имён простой; основная модерация — вы, при подтверждении.

## Локальная проверка
`python -m http.server 8765 --directory docs` → http://localhost:8765
