# Google Play — матеріали для PARTSLINE (`net.partsline.app`)

## Посилання для Play Console

- **Privacy policy URL:** `https://partsline.net/confidentialite`
- **Account deletion URL** (Data safety): `https://partsline.net/suppression-compte`
- Видалення в додатку: *Mon compte → Supprimer mon compte*.

## Перед відправкою на рев'ю

1. **App access**: для рев'юера створіть тестовий акаунт (email + пароль) і вкажіть його в розділі *App access*.

---

## Store listing

Мова за замовчуванням: **Français (France) – fr-FR** (сайт і додаток французькою).

**Назва додатку** (≤ 30 символів)
```
PARTSLINE – Pièces auto
```

**Короткий опис** (≤ 80 символів)
```
Pièces auto pour votre véhicule, commande en ligne et rendez-vous atelier.
```

**Повний опис** (≤ 4000 символів)
```
PARTSLINE, c'est la boutique de pièces auto partsline.net dans votre poche.

TROUVEZ LA BONNE PIÈCE
• Recherche par plaque d'immatriculation, par modèle ou par numéro VIN
• Filtre de compatibilité avec votre véhicule
• Schémas de pièces, références OE, marques et caractéristiques détaillées
• Catalogue complet par catégories et recherche instantanée

COMMANDEZ EN QUELQUES SECONDES
• Panier synchronisé avec votre compte
• Livraison à domicile ou retrait
• Paiement sécurisé par carte, Google Pay ou Apple Pay (Stripe)
• Suivi de vos commandes

PRENEZ RENDEZ-VOUS À L'ATELIER
• Choisissez la prestation, la date et l'heure
• Confirmation et suivi du statut de votre rendez-vous

VOTRE GARAGE
• Enregistrez vos véhicules
• Consultez l'historique d'entretien de votre voiture

COMPTE CLIENT
• Commandes, rendez-vous, adresse et profil au même endroit
• Notifications sur l'état de vos commandes et rendez-vous
```

**Категорія:** Shopping (альтернатива: Auto & Vehicles).
**Контакти:** email підтримки (обов'язково), сайт `https://partsline.net`.

**Графіка**
| Що | Розмір |
|---|---|
| Іконка | 512×512 PNG, ≤ 1 MB (можна взяти `assets/images/icon.png`, збільшивши до 512) |
| Feature graphic | 1024×500 JPG/PNG, без прозорості |
| Скріншоти телефону | 2–8 шт., 9:16, мін. 1080 px по короткій стороні. Рекомендую: головна з пошуком авто, каталог, товар, кошик/оплата, запис в ательє, гараж |

---

## Data safety (відповіді для анкети)

**Загальні питання**
- Збирає або передає дані користувачів? → **Так**
- Усі дані шифруються під час передачі? → **Так** (HTTPS)
- Користувач може запросити видалення даних? → **Так** (після того, як буде зроблено пункт 2 з блокерів)

**Типи даних** (усі: *Collected = Yes*, *Shared = No*. Stripe і Firebase — постачальники послуг, тому це не вважається передачею)

| Категорія → тип | Обов'язково? | Мета |
|---|---|---|
| Personal info → Name | Так | App functionality, Account management |
| Personal info → Email address | Так | App functionality, Account management |
| Personal info → Phone number | Так | App functionality (замовлення, запис) |
| Personal info → Address | Так (для доставки) | App functionality |
| Personal info → User IDs | Так | Account management |
| Personal info → Other info (номер авто, VIN, назва компанії, VAT) | Ні | App functionality |
| Financial info → User payment info | Так (при оплаті карткою) | App functionality (обробляє Stripe SDK) |
| Financial info → Purchase history | Так | App functionality |
| App activity → Other actions (кошик, записи) | Так | App functionality |
| Device or other IDs (FCM push-токен) | Ні | App functionality (сповіщення) |

Не збирається: геолокація, контакти, фото/відео, файли, аудіо, здоров'я, повідомлення, історія браузера, крашлоги, аналітика (у додатку немає Sentry/Analytics/Crashlytics).

---

## Інші розділи анкети
- **Ads:** No, додаток не містить реклами.
- **Content rating:** категорія *Utility / Shopping*, на всі питання про насильство тощо відповідь «Ні». Очікуваний рейтинг: PEGI 3 / Everyone.
- **Target audience:** 18+ (через онлайн-оплату).
- **News app:** No. **Government app:** No. **Financial features:** No (лише оплата покупок).
- **Health apps:** No.
