Запуск проекту для windows.
1. Ставим dokcer
2. Ставим Node js 
3. Запуск docker-compose up -d
4. Перевірити docker ps
5. npm install
6. Прогнати Prisma міграції npx prisma migrate dev   або, якщо схеми вже згенеровані: npx prisma db push
7. Перевіряєш: npx prisma studio
8. Запустити Next.js npm run dev
9. Для збереження файлі використовується S3 сховище. Для дева можна використовувати minio ставиться докері. 
10. Як що перший раз піднімаєтьсяпроект потрібно зайти на 
    http://localhost:9001 і створити репозиторій  partsline. Для dev використовується partsline.
11. .env потрібно прописати доступ до БД.
12. .env потрібно прописати доступ до S3.

