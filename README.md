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

### Checkout order summary

- FE-15 supplies the actual quoted aggregate VND amount for each complete selection list via
  `setSeatSelections(selections, quotedTotal)` and `setAncillaries(selections, quotedTotal)`.
  The ancillary quote excludes seats. Pass zero only for a confirmed free selection and omit the
  quote when it is unavailable. Submit quotes only for the current selection and itinerary.
  A new reprice clears the quotes, and a different flight or fare also clears the selections.
  Booking creation still uses the original request shape.
- FE-13 captures the current booking ID and PNR when starting a voucher mutation. On successful
  apply or removal, pass that identity and the full server breakdown to
  `updateBookingPriceBreakdown({ bookingId, pnrCode }, priceBreakdown)`.
  Keep voucher mutations ordered for the same booking. A typed code or validate-only response
  does not change the breakdown. Once a booking exists, the sidebar uses the server grand total and
  displays the ancillary aggregate, which already includes seats.
