// Настройки сайта. Всё здесь публично (видно в коде страницы) — секретов сюда не класть.
// Пока supabaseUrl пустой, сайт работает в ТЕСТОВОМ режиме: заказы хранятся только в этом браузере.
window.MD_CONFIG = {
  // Supabase → Project Settings → API: Project URL
  supabaseUrl: 'https://oizgqhwhyjknbwibqgvi.supabase.co',
  // Supabase → Project Settings → API Keys: publishable (или anon public) key. НЕ secret / service_role!
  supabaseAnonKey: 'sb_publishable_P6qf-hA1Pfz4B71woxUjXg_-cZfwk_c',
  // Автоматическая оплата (PayPal Checkout). Client ID публичный, Secret — только в секретах Supabase.
  // Пусто → сайт работает по-старому: код заказа + paypal.me + ручное подтверждение.
  // LIVE — настоящие деньги (приложение «One Million Dots» в PayPal Developer → Live).
  // Песочница для тестов: AXsww2utevSravx2I9LNe4rlSE6ZlmkxkO76LYcgvXSRgoRTHgD4bNh1wLJsL9Y-3TU-02iSzT0l7Sf4 (+ PAYPAL_ENV=sandbox в Supabase)
  paypalClientId: 'BAAiKeCByrUdUo0ZkQoVNJTbzzv1pHizwCkPehT-7a9shqjeV4o_VMwUQsO_RnjwwlZc3mDoHfaL79520M',
  // Имя из ссылки paypal.me/ИМЯ (без https и слешей) — запасной способ оплаты
  paypalMe: 'Dollarwal',
  // Как PayPal покажет получателя на странице оплаты — чтобы покупатель не испугался чужого имени
  payeeLabel: 'Ayzharyk Timur (@Dollarwal)',
  // Почта для вопросов и возвратов — показывается на сайте
  contactEmail: 'tisn4823@gmail.com'
};
