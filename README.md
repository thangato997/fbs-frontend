# FBS-WEB Frontend (`fbs-frontend`)

Giao diện Web (Cổng Khách hàng & Cổng Quản trị CSKH/Vận hành) cho hệ thống đặt vé máy bay **Flight Booking System (FBS-WEB)**.

- **Tài liệu thiết kế & OpenAPI:** Submodule [`docs/`](./docs) (`thangato997/fbs-docs`)
- **Backend Repository:** [`thangato997/fbs-backend`](https://github.com/thangato997/fbs-backend)
- **Bảng công việc:** [GitHub Project #1](https://github.com/users/thangato997/projects/1)
- **Quy ước nhóm:** Xem [`CONTRIBUTING.md`](./CONTRIBUTING.md) và [`AGENTS.md`](./AGENTS.md)

## Yêu cầu môi trường

- **Node.js 26 LTS** (khuyến nghị dùng `nvm use` với file `.nvmrc`)
- Git có hỗ trợ submodule

## Cài đặt nhanh

```bash
git clone --recurse-submodules https://github.com/thangato997/fbs-frontend.git
cd fbs-frontend
npm install
npm run api:generate
npm run dev
```

## Các lệnh kiểm tra chuẩn (Chạy trước khi mở PR)

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
