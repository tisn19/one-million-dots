// Настройки сайта. Всё здесь публично (видно в коде страницы) — секретов сюда не класть.
// Пока supabaseUrl пустой, сайт работает в ТЕСТОВОМ режиме: заказы хранятся только в этом браузере.
window.MD_CONFIG = {
  // Supabase → Project Settings → API: Project URL
  supabaseUrl: 'https://oizgqhwhyjknbwibqgvi.supabase.co',
  // Supabase → Project Settings → API Keys: publishable (или anon public) key. НЕ secret / service_role!
  supabaseAnonKey: 'sb_publishable_P6qf-hA1Pfz4B71woxUjXg_-cZfwk_c',
  // Имя из ссылки paypal.me/ИМЯ (без https и слешей)
  paypalMe: 'Dollarwal',
  // Как PayPal покажет получателя на странице оплаты — чтобы покупатель не испугался чужого имени
  payeeLabel: 'Ayzharyk Timur (@Dollarwal)',
  // Почта для вопросов и возвратов — показывается на сайте
  contactEmail: 'tisn4823@gmail.com'
};
