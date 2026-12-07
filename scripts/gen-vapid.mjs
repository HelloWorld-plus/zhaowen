#!/usr/bin/env node
// 朝闻 · 生成 Web Push 用的 VAPID 密钥对
// 只打印到终端，不写文件；私钥不要提交进仓库
import { createECDH } from "node:crypto";

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const publicKey = ecdh.getPublicKey().toString("base64url");
const privateKey = ecdh.getPrivateKey().toString("base64url");

console.log("VAPID 公钥（填入 web/config.js 的 VAPID_PUBLIC_KEY）：");
console.log(publicKey);
console.log("");
console.log("VAPID 私钥（存 GitHub Secret VAPID_PRIVATE_KEY，不要提交进仓库）：");
console.log(privateKey);
console.log("");
console.log("公钥也存一份到 GitHub Secret VAPID_PUBLIC_KEY。");
