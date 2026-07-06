# 中小企业数据安全合规管理平台 (Data Security Compliance Platform)

> 🎓 这是一个由个人独立设计、全栈开发并完成闭环自测的数据安全合规审查系统。

## 📖 项目简介
本项目结合网络空间安全专业背景，旨在帮助中小企业低成本实现敏感数据的资产盘点与安全合规态势监控。系统采用前后端分离架构搭建，并在开发完成后，全程以**专业软件测试工程师**的视角进行了严谨的功能跑测与安全排查，确保了系统的健壮性。

## 🛠️ 技术栈
- **前端:** Vue 3 + Vite + Pinia + Element Plus + Vue Router
- **后端:** Node.js + Express + JWT (鉴权) + bcryptjs (密码加密) + Helmet (安全中间件)
- **数据库:** MySQL

## ✨ 核心特性与测试亮点
- **核心业务闭环:** 实现了敏感资产自动化盘点、合规数据大屏展示及严格的用户权限体系。
- **API 接口规范:** 基于 RESTful 规范设计 API，采用 JWT 机制进行 Token 流转管理，经 Postman 深度联调测试，数据状态机流转准确。
- **高标准安全防护:** 在系统提测阶段主动开展漏洞排查，针对底层路由与参数校验进行了白盒走查，成功防御了潜在的 SQL 注入与水平越权等高危隐患。

## 🚀 快速启动

### 1. 数据库环境准备
请确保本地已安装 MySQL，并导入根目录下的初始化脚本：
```bash
mysql -u root -p < init_database.sql
```
*(注：需在后端的 `.env` 或配置文件中配置正确的数据库连接账号密码)*

### 2. 启动后端服务 (Backend)
```bash
cd backend
npm install
npm run dev  # 或 npm start
```

### 3. 启动前端页面 (Frontend)
```bash
cd frontend
npm install
npm run dev
```
前端服务启动完成后，请在浏览器中打开控制台输出的本地地址（如 `http://localhost:5173`）进行访问。
