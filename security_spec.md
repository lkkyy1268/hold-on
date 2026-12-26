# HoldOn Security Specification (Phase 0)

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`private`, `collections`, `tags`, `items`) belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. `ownerId` inside every document must equal `request.auth.uid` on create and remain immutable on update.
3. PII (`email`) is isolated in `/users/{userId}/private/account` and readable/writable only by the owner.
4. All document IDs (`userId`, `collectionId`, `tagId`, `itemId`, `docId`) match `^[a-zA-Z0-9_\-]+$` with length `1..128`.
5. No shadow/ghost fields may be written on create or update (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` + full entity validator on update).
6. All strings have explicit `.size()` upper bounds, and `tagIds` is bounded to `<= 50` elements with first-element type validation when non-empty.
7. `serverCreatedAt` and `serverUpdatedAt` must equal `request.time` (server timestamps). `serverCreatedAt` and `createdAt` are immutable after creation.
8. When `item.collectionId` is non-null, it must reference a valid existing collection ID owned by the same user (`exists(...)`).
9. Base64 image blobs are never persisted inside Firestore item documents (`imageUrl` <= 2048 chars); local multi-image uploads stay strictly in user-scoped IndexedDB.

## 2. Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. **Cross-user read**: User A calls `get('/users/userB/items/item_1')` -> DENIED.
2. **Cross-user list**: User A calls `list('/users/userB/items')` -> DENIED.
3. **Spoofed ownerId on create**: User A creates `/users/userA/items/item_1` with `ownerId: "userB"` -> DENIED.
4. **Unverified email write**: User with `email_verified: false` attempts to create a collection -> DENIED.
5. **Shadow / ghost field on create**: Create item containing `isAdmin: true` -> DENIED.
6. **Shadow / ghost field on update**: Update item adding `role: "superadmin"` -> DENIED.
7. **Immutable ownerId hijack**: Update item changing `ownerId` from `userA` to `userB` -> DENIED.
8. **Client timestamp forgery**: Create item with `serverCreatedAt: new Date(0)` instead of `serverTimestamp()` -> DENIED.
9. **ID poisoning**: Create item at `/users/userA/items/bad$id!` -> DENIED.
10. **Oversized string DoW**: Create item with `note` of 10,000 characters (> 4000) -> DENIED.
11. **Unbounded tagIds array**: Create item with `tagIds` containing 51 items (> 50) -> DENIED.
12. **Orphaned collectionId reference**: Create item with `collectionId: "nonexistent_col"` -> DENIED.
