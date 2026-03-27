# Huong dan chay du an

## Tong quan
- Du an la website giam sat nhiet do theo phong cach dashboard, tham khao cac hinh anh trong thu muc `images`.
- Website chay tren `localhost` va luu du lieu trong MySQL.
- Server tu dong tao database va bang `measurements` neu tai khoan MySQL co quyen tao schema.
- Ho tro them du lieu moi, doc du lieu de ve bieu do, hien thi lich su va xuat file `.csv` mo duoc bang Excel.

## Chuan bi MySQL
1. Cai va khoi dong MySQL Server tren may local.
2. Tao file `.env` bang cach copy tu `.env.example`.
3. Dien thong tin ket noi MySQL trong `.env`:
   - `DB_HOST`
   - `DB_PORT`
   - `DB_USER`
   - `DB_PASSWORD`
   - `DB_NAME`
4. Dam bao tai khoan MySQL co quyen tao database hoac da ton tai schema `DB_NAME`.

## Cach chay
1. Mo terminal tai thu muc `D:\quickla`.
2. Chay `npm install` de cai package `mysql2`.
3. Chay `npm start`.
4. Mo trinh duyet tai `http://localhost:3000`.

## Tinh nang chinh
- Dashboard 3 khu vuc HT-1, HT-2, HT-3 voi gia tri dat va gia tri do thuc te.
- Bieu do xu huong nhiet do bang `HTML canvas`, khong can thu vien ngoai.
- Form nhap du lieu de luu vao MySQL.
- Xuat CSV theo may va khoang thoi gian de dung voi Excel.
- Bang lich su hien thi cac ban ghi moi nhat doc truc tiep tu MySQL.

## Cau truc
- `server.js`: web server Node.js va API ket noi MySQL.
- `schema.sql`: cau truc bang `measurements`.
- `.env.example`: mau bien moi truong ket noi database.
- `public/index.html`: giao dien chinh.
- `public/styles.css`: giao dien va responsive UI.
- `public/app.js`: logic fetch API, render card, bang va bieu do.

## Ghi chu
- Tai lieu duoc viet bang tieng Viet khong dau de tranh loi ma hoa.
- Neu server bao loi ket noi, can kiem tra lai MySQL dang chay va thong tin `.env`.
