# ReLive – Give Your Things a New Life ♻️

ReLive is a web-based platform designed to encourage sustainable living by giving unused items a second chance. Users can list items for reuse or sale, request repair services, and arrange scrap collection through a single platform.

## 🌟 Features

- **Reuse & Sell:** List unused items with descriptions, prices, locations, and photos.
- **Repair Requests:** Submit repair requests and connect with repair providers.
- **Scrap Management:** Submit scrap pickup requests and connect with scrap collectors.
- **Image Uploads:** Upload and preview item photos (JPG, PNG, WebP; maximum 5 MB).
- **User Authentication:** Secure user authentication using JWT.
- **Real-Time Chat:** Communicate with other users using Socket.IO.
- **Notifications:** Receive updates about requests and activities.
- **Online Status:** View users' online availability.

## 🛠️ Tech Stack

**Frontend**
- HTML5
- CSS3
- JavaScript

**Backend**
- Node.js
- Express.js
- MongoDB
- Mongoose
- Multer
- Socket.IO
- JSON Web Tokens (JWT)

## 📁 Project Structure

```text
ReLive/
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
│
├── backend/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── uploads/
│   ├── server.js
│   ├── package.json
│   └── .env
│
└── README.md
```

## ⚙️ Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/vishalreddy-44/ReLive.git
cd ReLive
```

### 2. Install backend dependencies

```bash
cd backend
npm install
```

### 3. Configure environment variables

Create a `.env` file inside the backend folder.

Add:

```env
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
PORT=5000
```

Replace the placeholder values with your own credentials.

### 4. Start the backend server

```bash
npm start
```

The backend runs at:

`http://localhost:5000`

### 5. Run the frontend

Open the `frontend/index.html` file using VS Code Live Server.

## 📸 Image Upload

ReLive uses Multer for image uploads.

- Supported formats: JPG, PNG, WebP.
- Maximum image size: 5 MB.
- Images are stored in the backend `uploads` directory during local development.
- MongoDB stores the corresponding image paths.

## 🔐 Security

- JWT-based authentication.
- Environment variables for sensitive configuration.
- Uploaded images and environment files are excluded from Git tracking.

## 👨‍💻 Developer

**Vishal Reddy Aarikatla**

GitHub: https://github.com/vishalreddy-44

---

*ReLive – Reduce waste, reuse resources, and build a sustainable future.*