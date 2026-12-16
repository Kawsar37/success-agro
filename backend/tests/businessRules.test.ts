import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../src/app.js";
import { seedDatabase } from "../src/seeds/seed.js";
import { InventoryBalance } from "../src/models/Inventory.js";
import { User } from "../src/models/User.js";
import { Territory } from "../src/models/Territory.js";
import { SalesOfficer } from "../src/models/SalesOfficer.js";
import { Dealer } from "../src/models/Dealer.js";
import { ProductCategory, UnitOfMeasurement } from "../src/models/ProductMeta.js";
import { Product } from "../src/models/Product.js";
import { Warehouse } from "../src/models/WarehouseAndSupplier.js";
import { Account } from "../src/models/FinancialAccounts.js";

let mongod: MongoMemoryServer;
let adminToken = "";
let salesOfficerToken = "";

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await seedDatabase();

  // Seed the minimum operational data expected by the integration scenarios
  const territory = await Territory.create({
    name: "Bogura Central",
    region: "Rajshahi",
    district: "Bogura",
  });

  const soUser = await User.create({
    name: "Bogura Sales Officer",
    email: "so.bogura@successagro.com",
    phone: "01711111111",
    password: "password123",
    role: "SalesOfficer",
    isActive: true,
  });

  const officer = await SalesOfficer.create({
    user: soUser._id,
    officerCode: "SO-BOG",
    name: soUser.name,
    phone: soUser.phone,
    territory: territory._id,
    isActive: true,
  });

  soUser.salesOfficerProfile = officer._id as any;
  await soUser.save();

  await Dealer.create({
    dealerCode: "DLR-9001",
    businessName: "Bogura Test Dealer",
    proprietorName: "Test Proprietor",
    phone: "01712345678",
    address: "Bogura Sadar, Bogura",
    territory: territory._id,
    assignedSalesOfficer: officer._id,
    creditLimit: 500000,
    openingBalance: 50000,
    currentBalance: 50000,
    sessionBalances: [
      {
        year: new Date().getFullYear(),
        session: "JAN_JUN",
        openingBalance: 50000,
        currentBalance: 50000,
      },
      {
        year: new Date().getFullYear(),
        session: "JUL_DEC",
        openingBalance: 0,
        currentBalance: 0,
      },
    ],
  });

  const category = await ProductCategory.create({ name: "Fertilizer" });
  const unit = await UnitOfMeasurement.create({
    name: "Kilogram",
    symbol: "kg",
    baseType: "weight",
  });
  await Product.create({
    productCode: "PROD-TEST-001",
    name: "Test Fertilizer",
    category: category._id,
    unit: unit._id,
    packSize: "1 kg",
    cartonSize: 20,
    tradePrice: 100,
    mrp: 120,
  });

  await Warehouse.create({
    code: "WH-TEST-001",
    name: "Central Warehouse",
    location: "Bogura",
    type: "Central",
  });

  await Account.create({
    name: "Petty Cash",
    type: "Cash",
    currentBalance: 100000,
    openingBalance: 100000,
  });
  await Account.create({
    name: "Islami Bank Current A/C",
    type: "Bank",
    currentBalance: 100000,
    openingBalance: 100000,
  });

  // Login Admin
  const adminRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: "admin@successagro.com", password: "password123" });
  expect(adminRes.status).toBe(200);
  adminToken = adminRes.body.data.token;

  // Login Sales Officer
  const soRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: "so.bogura@successagro.com", password: "password123" });
  expect(soRes.status).toBe(200);
  salesOfficerToken = soRes.body.data.token;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe("Success Agro ERP - Authentication & Role Verification", () => {
  it("allows Admin to log in and receive JWT", () => {
    expect(adminToken).toBeDefined();
    expect(adminToken.length).toBeGreaterThan(20);
  });

  it("blocks unauthenticated access to protected routes", async () => {
    const res = await request(app).get("/api/v1/master-data/dealers");
    expect(res.status).toBe(401);
  });

  it("changes a user's password and requires the new password on next login", async () => {
    const user = await User.create({
      name: "Password Test User",
      email: "password.test@successagro.com",
      phone: "01799999999",
      password: "TempPass@123",
      role: "Admin",
      isActive: true,
    });

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "TempPass@123" });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.token;

    const wrongCurrentRes = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "WrongPass@123", newPassword: "FreshPass@123" });
    expect(wrongCurrentRes.status).toBe(400);

    const shortPasswordRes = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "TempPass@123", newPassword: "short" });
    expect(shortPasswordRes.status).toBe(400);

    const changeRes = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "TempPass@123", newPassword: "FreshPass@123" });
    expect(changeRes.status).toBe(200);

    const oldLoginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "TempPass@123" });
    expect(oldLoginRes.status).toBe(401);

    const newLoginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "FreshPass@123" });
    expect(newLoginRes.status).toBe(200);
  });
});

describe("Success Agro ERP - Sales Officer Strict Isolation Rules", () => {
  it("BLOCKS Sales Officer from accessing financial accounts", async () => {
    const res = await request(app)
      .get("/api/v1/accounts/accounts")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    expect(res.status).toBe(403);
    expect(res.body.message).toContain("Access Denied");
  });

  it("BLOCKS Sales Officer from accessing raw material & warehouse inventory balances", async () => {
    const res = await request(app)
      .get("/api/v1/inventory/balances")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    expect(res.status).toBe(403);
  });

  it("BLOCKS Sales Officer from viewing employee payroll", async () => {
    const res = await request(app)
      .get("/api/v1/employees/salaries")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    expect(res.status).toBe(403);
  });

  it("BLOCKS Sales Officer from accessing executive financial reports", async () => {
    const res = await request(app)
      .get("/api/v1/reports/financial")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    expect(res.status).toBe(403);
  });
});

describe("Success Agro ERP - Order Creation & Workflow", () => {
  let createdOrderId = "";

  it("allows Sales Officer to submit a sales order for a dealer", async () => {
    const dealersRes = await request(app)
      .get("/api/v1/master-data/dealers")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    const dealerId = dealersRes.body.data[0]._id;

    const productsRes = await request(app)
      .get("/api/v1/master-data/products")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    const productId = productsRes.body.data[0]._id;

    const res = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${salesOfficerToken}`)
      .send({
        dealerId,
        items: [{ productId, quantity: 10 }],
        deliveryAddress: "Sariakandi Depot",
      });

    expect(res.status).toBe(201);
    expect(res.body.data.orderNumber).toMatch(/^SO-\d{4}-\d{5}$/);
    expect(res.body.data.status).toBe("PENDING");
    createdOrderId = res.body.data._id;
  });

  it("allows Admin to approve the pending order", async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/${createdOrderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "APPROVED" });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("APPROVED");
  });
});

describe("Success Agro ERP - Admin Provisions Sales Officer & Delivery Man", () => {
  it("allows Admin to provision a new Delivery Man", async () => {
    const res = await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Abul Kashem (Driver)",
        email: "kashem.driver@successagro.com",
        phone: "01799999999",
        password: "password123",
        role: "DeliveryMan",
        vehicleNumber: "BOG-TA-1234",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe("DeliveryMan");
  });

  it("allows Admin to provision a new Sales Officer", async () => {
    const res = await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Shakil Ahmed",
        email: "shakil.so@successagro.com",
        phone: "01788888888",
        password: "password123",
        role: "SalesOfficer",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe("SalesOfficer");
    expect(res.body.data.salesOfficerProfile).toBeDefined();
  });
});

describe("Success Agro ERP - Pricing & Role Permissions Enforcement", () => {
  it("BLOCKS Sales Officer from altering product prices or setting discounts during order creation", async () => {
    const dealersRes = await request(app)
      .get("/api/v1/master-data/dealers")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    const dealerId = dealersRes.body.data[0]._id;

    const productsRes = await request(app)
      .get("/api/v1/master-data/products")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    const product = productsRes.body.data[0];

    // Attempt to book with custom manipulated price (10 tk instead of product.tradePrice) and 500 tk discount
    const res = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${salesOfficerToken}`)
      .send({
        dealerId,
        items: [{ productId: product._id, quantity: 2, unitPrice: 10 }],
        discountAmount: 500,
      });

    expect(res.status).toBe(201);
    // Enforces fixed tradePrice set by Admin
    expect(res.body.data.items[0].unitPrice).toBe(product.tradePrice);
    expect(res.body.data.discountAmount).toBe(0);
    expect(res.body.data.totalAmount).toBe(product.tradePrice * 2);
  });

  it("BLOCKS Sales Officer from modifying order status", async () => {
    const ordersRes = await request(app)
      .get("/api/v1/orders")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    const orderId = ordersRes.body.data[0]._id;

    const res = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${salesOfficerToken}`)
      .send({ status: "APPROVED" });

    expect(res.status).toBe(403);
  });

  it("allows Admin to add a new product item and set its dealer trade price & MRP", async () => {
    const res = await request(app)
      .post("/api/v1/master-data/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Agro Shield Fungicide 250ml",
        packSize: "250 ml",
        cartonSize: 24,
        tradePrice: 420,
        mrp: 500,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("Agro Shield Fungicide 250ml");
    expect(res.body.data.tradePrice).toBe(420);
    expect(res.body.data.mrp).toBe(500);

    const newProdId = res.body.data._id;

    // Admin updates prices
    const updateRes = await request(app)
      .put(`/api/v1/master-data/products/${newProdId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        tradePrice: 450,
        mrp: 530,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.tradePrice).toBe(450);
    expect(updateRes.body.data.mrp).toBe(530);
  });
});

describe("Success Agro ERP - Manual Cash, Bank & Dealer Collections Controls", () => {
  it("allows Admin to perform manual cash-in (deposit) and cash-out (withdrawal)", async () => {
    const accountsRes = await request(app)
      .get("/api/v1/accounts/accounts")
      .set("Authorization", `Bearer ${adminToken}`);
    const account = accountsRes.body.data[0];
    const initialBalance = account.currentBalance;

    // Deposit 25,000 BDT
    const depositRes = await request(app)
      .post("/api/v1/accounts/manual-adjustment")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        accountId: account._id,
        type: "DEPOSIT",
        amount: 25000,
        reason: "Owner manual cash injection",
      });

    expect(depositRes.status).toBe(200);
    expect(depositRes.body.data.currentBalance).toBe(initialBalance + 25000);

    // Withdraw 5,000 BDT
    const withdrawRes = await request(app)
      .post("/api/v1/accounts/manual-adjustment")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        accountId: account._id,
        type: "WITHDRAWAL",
        amount: 5000,
        reason: "Factory emergency maintenance cash",
      });

    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.data.currentBalance).toBe(initialBalance + 25000 - 5000);
  });

  it("allows Admin to manually transfer funds between accounts", async () => {
    const accountsRes = await request(app)
      .get("/api/v1/accounts/accounts")
      .set("Authorization", `Bearer ${adminToken}`);
    const fromAcc = accountsRes.body.data[0];
    const toAcc = accountsRes.body.data[1];

    const transferRes = await request(app)
      .post("/api/v1/accounts/transfer")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fromAccountId: fromAcc._id,
        toAccountId: toAcc._id,
        amount: 10000,
        remarks: "Bank deposit transfer",
      });

    expect(transferRes.status).toBe(201);
    expect(transferRes.body.data.amount).toBe(10000);
  });

  it("allows Admin to manually record dealer collection, balancing dealer due and target account", async () => {
    const dealersRes = await request(app)
      .get("/api/v1/master-data/dealers")
      .set("Authorization", `Bearer ${adminToken}`);
    const dealer = dealersRes.body.data[0];
    const initialJanJunBalance = dealer.sessionBalances.find(
      (balance: any) => balance.session === "JAN_JUN"
    ).currentBalance;
    const initialJulDecBalance = dealer.sessionBalances.find(
      (balance: any) => balance.session === "JUL_DEC"
    ).currentBalance;

    const accountsRes = await request(app)
      .get("/api/v1/accounts/accounts")
      .set("Authorization", `Bearer ${adminToken}`);
    const account = accountsRes.body.data[0];
    const initialAccBal = account.currentBalance;

    const colRes = await request(app)
      .post("/api/v1/accounts/collections")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        dealerId: dealer._id,
        accountId: account._id,
        amount: 15000,
        paymentMethod: "Cash",
        session: "JAN_JUN",
        sessionYear: new Date().getFullYear(),
        remarks: "Manual counter collection",
      });

    expect(colRes.status).toBe(201);
    expect(colRes.body.data.collectionNumber).toMatch(/^COL-\d{4}-\d{5}$/);

    // Verify only the selected session's dealer due was reduced by 15,000
    const updatedDealerRes = await request(app)
      .get(`/api/v1/master-data/dealers/${dealer._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    const updatedDealer = updatedDealerRes.body.data;
    const updatedJanJunBalance = updatedDealer.sessionBalances.find(
      (balance: any) => balance.session === "JAN_JUN"
    );
    const updatedJulDecBalance = updatedDealer.sessionBalances.find(
      (balance: any) => balance.session === "JUL_DEC"
    );

    expect(updatedJanJunBalance.currentBalance).toBe(initialJanJunBalance - 15000);
    expect(updatedJulDecBalance.currentBalance).toBe(initialJulDecBalance);
    expect(updatedDealer.currentBalance).toBe(initialJanJunBalance - 15000);

    // Verify account balance increased by 15,000
    const updatedAccsRes = await request(app)
      .get("/api/v1/accounts/accounts")
      .set("Authorization", `Bearer ${adminToken}`);
    const updatedAcc = updatedAccsRes.body.data.find((a: any) => a._id === account._id);
    expect(updatedAcc.currentBalance).toBe(initialAccBal + 15000);
  });

  it("BLOCKS Sales Officer from direct cash adjustments or approving collections", async () => {
    // Attempt cash adjustment
    const adjRes = await request(app)
      .post("/api/v1/accounts/manual-adjustment")
      .set("Authorization", `Bearer ${salesOfficerToken}`)
      .send({
        accountId: "507f1f77bcf86cd799439011",
        type: "DEPOSIT",
        amount: 5000,
      });
    expect(adjRes.status).toBe(403);
  });
});

describe("Success Agro ERP - Sales Officer Collection & Bank Deposit with Admin Approval Workflow", () => {
  let soDealerId = "";
  let depositAccountId = "";
  let pendingCollectionId = "";

  it("allows Sales Officer to view available company deposit bank accounts", async () => {
    const res = await request(app)
      .get("/api/v1/accounts/collections/deposit-accounts")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    depositAccountId = res.body.data[0]._id;
  });

  it("allows Sales Officer to submit collected money with M.R. number and bank deposit slip as Pending", async () => {
    const dealersRes = await request(app)
      .get("/api/v1/master-data/dealers")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    expect(dealersRes.status).toBe(200);
    expect(dealersRes.body.data.length).toBeGreaterThan(0);
    soDealerId = dealersRes.body.data[0]._id;

    const initialDue = dealersRes.body.data[0].currentBalance;

    const res = await request(app)
      .post("/api/v1/accounts/collections")
      .set("Authorization", `Bearer ${salesOfficerToken}`)
      .send({
        dealerId: soDealerId,
        accountId: depositAccountId,
        amount: 15000,
        paymentMethod: "BankTransfer",
        moneyReceiptNumber: "MR-8821",
        depositSlipNumber: "DEP-SLIP-4019",
        session: "JUL_DEC",
        sessionYear: new Date().getFullYear(),
        depositDate: "2026-10-17",
        remarks: "Collected payment for winter batch, deposited to Islami Bank",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("Pending");
    expect(res.body.data.moneyReceiptNumber).toBe("MR-8821");
    expect(res.body.data.depositSlipNumber).toBe("DEP-SLIP-4019");
    pendingCollectionId = res.body.data._id;

    // Verify dealer balance is NOT yet deducted while Pending
    const checkDealer = await request(app)
      .get(`/api/v1/master-data/dealers/${soDealerId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(checkDealer.body.data.currentBalance).toBe(initialDue);
  });

  it("shows pending collections count for Admin sidebar notification badge", async () => {
    const res = await request(app)
      .get("/api/v1/accounts/collections/pending-count")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.pendingCount).toBeGreaterThan(0);
  });

  it("BLOCKS Sales Officer from approving their own collection", async () => {
    const res = await request(app)
      .patch(`/api/v1/accounts/collections/${pendingCollectionId}/approve`)
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    expect(res.status).toBe(403);
  });

  it("allows Admin to approve the collection, deducting dealer due and crediting general ledger", async () => {
    const dealerBefore = await request(app)
      .get(`/api/v1/master-data/dealers/${soDealerId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    const julDecBefore = dealerBefore.body.data.sessionBalances.find(
      (balance: any) => balance.session === "JUL_DEC"
    ).currentBalance;
    const janJunBefore = dealerBefore.body.data.sessionBalances.find(
      (balance: any) => balance.session === "JAN_JUN"
    ).currentBalance;

    const res = await request(app)
      .patch(`/api/v1/accounts/collections/${pendingCollectionId}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("Approved");

    // Verify only the selected session's dealer balance is reduced by 15000
    const dealerAfter = await request(app)
      .get(`/api/v1/master-data/dealers/${soDealerId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    const julDecAfter = dealerAfter.body.data.sessionBalances.find(
      (balance: any) => balance.session === "JUL_DEC"
    );
    const janJunAfter = dealerAfter.body.data.sessionBalances.find(
      (balance: any) => balance.session === "JAN_JUN"
    );

    expect(julDecAfter.currentBalance).toBe(julDecBefore - 15000);
    expect(janJunAfter.currentBalance).toBe(janJunBefore);
    expect(dealerAfter.body.data.currentBalance).toBe(julDecBefore - 15000);

    // Verify Dealer General Ledger has the M.R. entry
    const ledgerRes = await request(app)
      .get(`/api/v1/accounts/dealer-ledger/${soDealerId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    const matchingEntry = ledgerRes.body.data.entries.find(
      (e: any) => e.moneyReceiptNumber === "MR-8821"
    );
    expect(matchingEntry).toBeDefined();
    expect(matchingEntry.credit).toBe(15000);
    expect(matchingEntry.session).toBe("JUL_DEC");
  });
});

describe("Success Agro ERP - Dealer Network Administration (Add, Modify, Delete)", () => {
  let createdDealerId = "";

  it("allows Admin to add a new dealer with credit limits and territory", async () => {
    const res = await request(app)
      .post("/api/v1/master-data/dealers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        businessName: "Bismillah Krishi Bhander",
        proprietorName: "Haji Nurul Islam",
        phone: "01712334455",
        address: "Dupchanchia Bazar, Bogura",
        creditLimit: 150000,
        openingBalance: 25000,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.businessName).toBe("Bismillah Krishi Bhander");
    expect(res.body.data.dealerCode).toMatch(/^DLR-\d{4}$/);
    expect(res.body.data.creditLimit).toBe(150000);
    expect(res.body.data.currentBalance).toBe(25000);
    createdDealerId = res.body.data._id;
  });

  it("allows Admin to modify dealer information and credit limit", async () => {
    const res = await request(app)
      .put(`/api/v1/master-data/dealers/${createdDealerId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        businessName: "Bismillah Krishi Bhander (Updated)",
        phone: "01712999999",
        creditLimit: 200000,
      });

    expect(res.status).toBe(200);
    expect(res.body.data.businessName).toBe("Bismillah Krishi Bhander (Updated)");
    expect(res.body.data.phone).toBe("01712999999");
    expect(res.body.data.creditLimit).toBe(200000);
  });

  it("BLOCKS Sales Officer from adding a new dealer", async () => {
    const res = await request(app)
      .post("/api/v1/master-data/dealers")
      .set("Authorization", `Bearer ${salesOfficerToken}`)
      .send({
        businessName: "Unauthorized Dealer Store",
        proprietorName: "Malik",
        phone: "01700000000",
        address: "Test",
      });

    expect(res.status).toBe(403);
  });

  it("BLOCKS Sales Officer from modifying an existing dealer", async () => {
    const res = await request(app)
      .put(`/api/v1/master-data/dealers/${createdDealerId}`)
      .set("Authorization", `Bearer ${salesOfficerToken}`)
      .send({
        businessName: "Hacked Dealer Name",
      });

    expect(res.status).toBe(403);
  });

  it("BLOCKS Sales Officer from deleting a dealer", async () => {
    const res = await request(app)
      .delete(`/api/v1/master-data/dealers/${createdDealerId}`)
      .set("Authorization", `Bearer ${salesOfficerToken}`);

    expect(res.status).toBe(403);
  });

  it("allows Admin to delete a dealer from the network", async () => {
    const res = await request(app)
      .delete(`/api/v1/master-data/dealers/${createdDealerId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);

    // Verify dealer is gone
    const getRes = await request(app)
      .get(`/api/v1/master-data/dealers/${createdDealerId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(getRes.status).toBe(404);
  });
});

describe("Success Agro ERP - Movement Notification System for Admin", () => {
  let createdNotifId = "";

  it("creates an Admin notification when a Sales Officer books a sales order", async () => {
    const dealersRes = await request(app)
      .get("/api/v1/master-data/dealers")
      .set("Authorization", `Bearer ${adminToken}`);
    const dealerId = dealersRes.body.data[0]._id;

    const productsRes = await request(app)
      .get("/api/v1/master-data/products")
      .set("Authorization", `Bearer ${adminToken}`);
    const productId = productsRes.body.data[0]._id;

    // Sales officer places order
    const orderRes = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${salesOfficerToken}`)
      .send({
        dealerId,
        items: [{ productId, quantity: 5 }],
      });
    expect(orderRes.status).toBe(201);

    // Verify notification was created for Admin
    const notifsRes = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(notifsRes.status).toBe(200);
    expect(notifsRes.body.data.notifications.length).toBeGreaterThan(0);

    const orderNotif = notifsRes.body.data.notifications.find(
      (n: any) => n.type === "ORDER_CREATED"
    );
    expect(orderNotif).toBeDefined();
    expect(orderNotif.title).toContain("New Sales Order Placed");
    expect(orderNotif.isRead).toBe(false);
    createdNotifId = orderNotif._id;
  });

  it("creates an Admin notification when Delivery status moves to Dispatched and Delivered", async () => {
    // Admin creates an invoice
    const dealersRes = await request(app)
      .get("/api/v1/master-data/dealers")
      .set("Authorization", `Bearer ${adminToken}`);
    const dealerId = dealersRes.body.data[0]._id;

    const productsRes = await request(app)
      .get("/api/v1/master-data/products")
      .set("Authorization", `Bearer ${adminToken}`);
    const productId = productsRes.body.data[0]._id;

    const whRes = await request(app)
      .get("/api/v1/master-data/warehouses")
      .set("Authorization", `Bearer ${adminToken}`);
    const warehouseId = whRes.body.data[0]._id;

    // Seed finished good balance in warehouse
    await InventoryBalance.findOneAndUpdate(
      { warehouse: warehouseId, itemType: "FinishedGood", product: productId },
      { quantityOnHand: 50, availableQuantity: 50, reservedQuantity: 0 },
      { upsert: true }
    );

    const invRes = await request(app)
      .post("/api/v1/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        dealerId,
        warehouseId,
        items: [{ productId, quantity: 2 }],
      });
    expect(invRes.status).toBe(201);
    const invoiceId = invRes.body.data._id;

    // Delivery man updates status to Dispatched (picked up)
    const pickupRes = await request(app)
      .patch(`/api/v1/invoices/${invoiceId}/delivery-status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "Dispatched" });
    expect(pickupRes.status).toBe(200);

    // Delivery man updates status to Delivered
    const deliverRes = await request(app)
      .patch(`/api/v1/invoices/${invoiceId}/delivery-status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "Delivered" });
    expect(deliverRes.status).toBe(200);

    // Check notifications
    const notifsRes = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(notifsRes.status).toBe(200);

    const deliveredNotif = notifsRes.body.data.notifications.find(
      (n: any) => n.type === "DELIVERY_COMPLETED"
    );
    expect(deliveredNotif).toBeDefined();
    expect(deliveredNotif.title).toContain("Delivery Completed");
  });

  it("allows Admin to mark a notification as read and mark all as read", async () => {
    // Mark one as read
    const readRes = await request(app)
      .patch(`/api/v1/notifications/${createdNotifId}/read`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.isRead).toBe(true);

    // Mark all as read
    const allRes = await request(app)
      .patch("/api/v1/notifications/read-all")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(allRes.status).toBe(200);

    // Verify unread count is 0
    const checkRes = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(checkRes.body.data.unreadCount).toBe(0);
  });

  it("BLOCKS Sales Officer from reading or managing Admin notifications", async () => {
    const res = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    expect(res.status).toBe(403);
  });
});

describe("Success Agro ERP - Dealer General Ledger (Customer Ledger Khata & Excel)", () => {
  let testDealerId = "";
  let createdLedgerEntryId = "";

  it("allows Admin to fetch dealers ledger summary", async () => {
    const res = await request(app)
      .get("/api/v1/accounts/dealers-ledger-summary")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    testDealerId = res.body.data[0]._id;
  });

  it("allows Admin to fetch individual dealer ledger with running balance & summary", async () => {
    const res = await request(app)
      .get(`/api/v1/accounts/dealer-ledger/${testDealerId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.dealer).toBeDefined();
    expect(res.body.data.summary).toBeDefined();
    expect(res.body.data.summary.closingBalance).toBeDefined();
    expect(Array.isArray(res.body.data.entries)).toBe(true);
  });

  it("allows Admin to add a general ledger entry for an individual dealer", async () => {
    const res = await request(app)
      .post("/api/v1/accounts/dealer-ledger")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        dealerId: testDealerId,
        date: "2026-10-15",
        invoiceNumber: "TEST-INV-101",
        invoiceAmount: 25000,
        cashInvoiceAmount: 0,
        paymentAmount: 0,
        adjustmentAmount: 0,
        returnAmount: 0,
        description: "Test Agrochemical Dispatch #101",
      });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.debit).toBe(25000);
    createdLedgerEntryId = res.body.data._id;
  });

  it("allows Admin to update a general ledger entry and recomputes balance", async () => {
    const res = await request(app)
      .put(`/api/v1/accounts/dealer-ledger/${createdLedgerEntryId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        invoiceAmount: 30000,
        description: "Updated Agrochemical Dispatch #101",
      });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.debit).toBe(30000);
  });

  it("allows Admin to delete a general ledger entry and reverses dealer balance", async () => {
    const res = await request(app)
      .delete(`/api/v1/accounts/dealer-ledger/${createdLedgerEntryId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("BLOCKS Sales Officer from accessing or modifying Dealer General Ledger", async () => {
    const getRes = await request(app)
      .get(`/api/v1/accounts/dealer-ledger/${testDealerId}`)
      .set("Authorization", `Bearer ${salesOfficerToken}`);
    expect(getRes.status).toBe(403);

    const postRes = await request(app)
      .post("/api/v1/accounts/dealer-ledger")
      .set("Authorization", `Bearer ${salesOfficerToken}`)
      .send({
        dealerId: testDealerId,
        invoiceAmount: 5000,
      });
    expect(postRes.status).toBe(403);
  });
});

describe("Success Agro ERP - Independent Half-Year Ledger Sessions & Territories", () => {
  const sessionYear = new Date().getFullYear();
  let territoryId = "";
  let sessionDealerId = "";

  it("creates a territory and assigns a new dealer to it with independent session openings", async () => {
    const territoryRes = await request(app)
      .post("/api/v1/master-data/territories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Session Test Territory",
        region: "Rajshahi",
        district: "Naogaon",
      });
    expect(territoryRes.status).toBe(201);
    territoryId = territoryRes.body.data._id;

    const dealerRes = await request(app)
      .post("/api/v1/master-data/dealers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        dealerCode: "DLR-SESSION-001",
        businessName: "Session Test Dealer",
        proprietorName: "Session Test Owner",
        phone: "01755555555",
        address: "Naogaon Sadar",
        territory: territoryId,
        creditLimit: 200000,
        sessionYear,
        janJunOpeningBalance: 10000,
        julDecOpeningBalance: 2000,
      });
    expect(dealerRes.status).toBe(201);
    sessionDealerId = dealerRes.body.data._id;

    const balances = dealerRes.body.data.sessionBalances;
    expect(balances.find((b: any) => b.session === "JAN_JUN").currentBalance).toBe(10000);
    expect(balances.find((b: any) => b.session === "JUL_DEC").currentBalance).toBe(2000);

    const filteredRes = await request(app)
      .get(`/api/v1/master-data/dealers?territory=${territoryId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.data.length).toBe(1);
    expect(filteredRes.body.data[0]._id).toBe(sessionDealerId);
  });

  it("posts manual ledger input only to the selected half-year session", async () => {
    const janJunRes = await request(app)
      .post("/api/v1/accounts/dealer-ledger")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        dealerId: sessionDealerId,
        date: `${sessionYear}-03-15`,
        session: "JAN_JUN",
        sessionYear,
        invoiceNumber: "SESSION-JJ-001",
        invoiceAmount: 5000,
      });
    expect(janJunRes.status).toBe(201);
    expect(janJunRes.body.data.session).toBe("JAN_JUN");

    const julDecRes = await request(app)
      .post("/api/v1/accounts/dealer-ledger")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        dealerId: sessionDealerId,
        date: `${sessionYear}-09-15`,
        session: "JUL_DEC",
        sessionYear,
        invoiceNumber: "SESSION-JD-001",
        invoiceAmount: 7000,
      });
    expect(julDecRes.status).toBe(201);
    expect(julDecRes.body.data.session).toBe("JUL_DEC");

    const janJunLedger = await request(app)
      .get(`/api/v1/accounts/dealer-ledger/${sessionDealerId}`)
      .query({ session: "JAN_JUN", sessionYear })
      .set("Authorization", `Bearer ${adminToken}`);
    expect(janJunLedger.status).toBe(200);
    expect(janJunLedger.body.data.entries).toHaveLength(1);
    expect(janJunLedger.body.data.entries[0].invoiceNumber).toBe("SESSION-JJ-001");
    expect(janJunLedger.body.data.summary.closingBalance).toBe(15000);

    const julDecLedger = await request(app)
      .get(`/api/v1/accounts/dealer-ledger/${sessionDealerId}`)
      .query({ session: "JUL_DEC", sessionYear })
      .set("Authorization", `Bearer ${adminToken}`);
    expect(julDecLedger.status).toBe(200);
    expect(julDecLedger.body.data.entries).toHaveLength(1);
    expect(julDecLedger.body.data.entries[0].invoiceNumber).toBe("SESSION-JD-001");
    expect(julDecLedger.body.data.summary.closingBalance).toBe(9000);

    const summary = await request(app)
      .get("/api/v1/accounts/dealers-ledger-summary")
      .query({ territoryId, session: "JAN_JUN", sessionYear })
      .set("Authorization", `Bearer ${adminToken}`);
    expect(summary.status).toBe(200);
    expect(summary.body.data).toHaveLength(1);
    expect(summary.body.data[0].currentBalance).toBe(15000);
    expect(summary.body.data[0].openingBalance).toBe(10000);
  });
});


