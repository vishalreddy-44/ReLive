/* =========================================
   RELIVE - FRONTEND SCRIPT
   (rebuilt top section: config, helpers,
    page navigation, login / register)
========================================= */

/* =========================================
   CONFIG
   NOTE: change API_BASE_URL if your backend
   uses a different host, port or prefix.
========================================= */

const SERVER_URL = "https://relive-backend-0023.onrender.com";
const API_BASE_URL = SERVER_URL + "/api";


/* =========================================
   SHARED STATE
========================================= */

let socket = null;
let allItems = [];
let chatList = [];
let currentChatId = null;
let currentChat = null;


/* =========================================
   AUTH HELPERS
========================================= */

function getToken() {
    return localStorage.getItem("reliveToken");
}

function getLoggedInUser() {
    try {
        const raw = localStorage.getItem("reliveUser");
        return raw ? JSON.parse(raw) : null;
    } catch (error) {
        return null;
    }
}

// Works with Mongo-style objects ({ _id }), plain { id }, populated
// documents, or an id string that was never populated.
function getId(value) {
    if (value === null || value === undefined) return "";
    if (typeof value === "string" || typeof value === "number") return value;
    return value._id || value.id || "";
}

function formatDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleString();
}

function showMessage(element, text, color) {
    if (!element) return;
    element.textContent = text;
    element.style.color = color || "";
}

function requireLogin() {
    if (getToken()) return true;

    alert("Please login to continue.");
    showPage(document.getElementById("auth-page"));
    showLoginForm();
    return false;
}


/* =========================================
   API REQUEST HELPER
========================================= */

async function apiRequest(endpoint, options = {}) {
    // A FormData body (photo upload) needs the browser to set its own
    // multipart Content-Type, so only send JSON headers for JSON bodies.
    const isFormData = typeof FormData !== "undefined" &&
        options.body instanceof FormData;

    const headers = Object.assign(
        isFormData ? {} : { "Content-Type": "application/json" },
        options.headers || {}
    );

    const token = getToken();
    if (token) {
        headers.Authorization = "Bearer " + token;
    }

    let response;

    try {
        response = await fetch(API_BASE_URL + endpoint, Object.assign({}, options, { headers }));
    } catch (networkError) {
        throw new Error("Cannot reach the server. Is the backend running on " + SERVER_URL + "?");
    }

    let data = {};

    try {
        data = await response.json();
    } catch (parseError) {
        data = {};
    }

    if (!response.ok) {
        // An expired / invalid token should send the user back to login.
        if (response.status === 401 && token) {
            localStorage.removeItem("reliveToken");
            localStorage.removeItem("reliveUser");
            updateNavbar();
        }

        throw new Error(data.message || data.error || "Request failed (" + response.status + ")");
    }

    return data;
}


/* =========================================
   PHOTOS: SHOWING THEM
========================================= */

// Turns whatever the server stored ("/uploads/a.jpg", "uploads\a.jpg",
// a full URL ...) into a URL the browser can load.
function getImageUrl(record) {
    if (!record) return "";

    let raw = record.image || record.imageUrl || record.photo || "";
    if (!raw || typeof raw !== "string") return "";

    raw = raw.replace(/\\/g, "/");

    if (/^(https?:|data:|blob:)/i.test(raw)) return raw;

    return SERVER_URL + (raw.charAt(0) === "/" ? "" : "/") + raw;
}

// Returns an <img> for a record, or null when it has no photo.
function createPhotoElement(record, className, altText) {
    const url = getImageUrl(record);
    if (!url) return null;

    const img = document.createElement("img");
    img.className = className;
    img.src = url;
    img.alt = altText || "Photo";
    img.loading = "lazy";

    return img;
}


/* =========================================
   PHOTOS: CHOOSING THEM WHEN LISTING
   Each form has two choices: "Without photo"
   (default) and "With photo".
========================================= */

const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const photoPreviewUrls = {};

function getPhotoMode(prefix) {
    const checked = document.querySelector(
        'input[name="' + prefix + '-photo-mode"]:checked'
    );

    return checked ? checked.value : "without";
}

function clearPhotoPreview(prefix) {
    const preview = document.getElementById(prefix + "-photo-preview");

    if (photoPreviewUrls[prefix]) {
        URL.revokeObjectURL(photoPreviewUrls[prefix]);
        delete photoPreviewUrls[prefix];
    }

    if (preview) {
        preview.removeAttribute("src");
        preview.hidden = true;
    }
}

function setupPhotoPicker(prefix) {
    const radios = document.querySelectorAll(
        'input[name="' + prefix + '-photo-mode"]'
    );
    const uploadBox = document.getElementById(prefix + "-photo-upload");
    const fileInput = document.getElementById(prefix + "-photo");
    const preview = document.getElementById(prefix + "-photo-preview");

    if (!radios.length || !uploadBox || !fileInput) return;

    function syncMode() {
        const withPhoto = getPhotoMode(prefix) === "with";

        uploadBox.hidden = !withPhoto;

        if (!withPhoto) {
            fileInput.value = "";
            clearPhotoPreview(prefix);
        }
    }

    radios.forEach(function (radio) {
        radio.addEventListener("change", syncMode);
    });

    fileInput.addEventListener("change", function () {
        clearPhotoPreview(prefix);

        const file = fileInput.files && fileInput.files[0];
        if (!file) return;

        if (!file.type || file.type.indexOf("image/") !== 0) {
            alert("Please choose an image file (JPG, PNG or WebP).");
            fileInput.value = "";
            return;
        }

        if (file.size > PHOTO_MAX_BYTES) {
            alert("That photo is too large. Please choose one under 5 MB.");
            fileInput.value = "";
            return;
        }

        if (preview) {
            photoPreviewUrls[prefix] = URL.createObjectURL(file);
            preview.src = photoPreviewUrls[prefix];
            preview.hidden = false;
        }
    });

    syncMode();
}

// Returns the chosen File, or null when "Without photo" is selected.
// Throws an Error (with a friendly message) if "With photo" is selected
// but nothing was chosen.
function getPhotoFile(prefix) {
    if (getPhotoMode(prefix) !== "with") return null;

    const fileInput = document.getElementById(prefix + "-photo");
    const file = fileInput && fileInput.files && fileInput.files[0];

    if (!file) {
        throw new Error(
            "You chose 'With photo' - please pick a photo, " +
            "or switch to 'Without photo'."
        );
    }

    return file;
}

function resetPhotoPicker(prefix) {
    const withoutOption = document.querySelector(
        'input[name="' + prefix + '-photo-mode"][value="without"]'
    );

    if (withoutOption) {
        withoutOption.checked = true;
        withoutOption.dispatchEvent(new Event("change"));
    }
}

// Without a photo the request is plain JSON (exactly as before).
// With a photo it becomes multipart form data so the file can travel too.
function buildRequestBody(fields, photoFile) {
    if (!photoFile) return JSON.stringify(fields);

    const formData = new FormData();

    Object.keys(fields).forEach(function (key) {
        formData.append(key, fields[key]);
    });

    formData.append("image", photoFile);

    return formData;
}

["reuse", "repair", "scrap"].forEach(setupPhotoPicker);


/* =========================================
   PAGE NAVIGATION
========================================= */

// Sections that are hidden by CSS (display: none) and shown with an
// inline display value.
const PAGE_IDS = [
    "home",
    "relive-flow",
    "reuse-section",
    "repair-section",
    "scrap-section",
    "how-it-works",
    "about",
    "explore",
    "marketplace-page",
    "auth-page",
    "my-activity-page",
    "role-dashboard",
    "chat-page",
    "notifications-page"
];

function showPage(page) {
    if (!page) return;

    PAGE_IDS.forEach(function (id) {
        const section = document.getElementById(id);
        if (!section) return;

        if (section.hasAttribute("hidden") || section.dataset.usesHidden) {
            section.dataset.usesHidden = "true";
            section.hidden = true;
        }

        section.style.display = "none";
    });

    // The AI call-to-action only belongs on the home / info pages.
    const aiSection = document.querySelector(".ai-section");
    if (aiSection) aiSection.style.display = "none";

    if (page.id === "home") {
        // Home = hero. Clearing inline display lets the CSS decide (grid/flex).
        page.style.display = "";
        if (aiSection) aiSection.style.display = "";
    } else {
        page.hidden = false;
        page.style.display = "block";
    }

    // Overlay pages lock body scrolling; everything else releases it.
    const isOverlay = page.id === "relive-flow" || page.classList.contains("path-section");
    document.body.classList.toggle("flow-open", isOverlay);

    window.scrollTo(0, 0);

    // Explore shows the latest listings (with photos), so refresh them.
    if (page.id === "explore" && typeof loadItems === "function") {
        loadItems();
    }
}


/* =========================================
   NAVBAR LINKS
========================================= */

document.querySelectorAll(".nav-links a, .logo").forEach(function (link) {
    const href = link.getAttribute("href");

    if (!href || href === "#" || href.charAt(0) !== "#") return;

    link.addEventListener("click", function (event) {
        event.preventDefault();

        const target = document.getElementById(href.slice(1));
        if (target) showPage(target);
    });
});

document.querySelectorAll(".footer .logo").forEach(function (link) {
    link.addEventListener("click", function (event) {
        event.preventDefault();
        showPage(document.getElementById("home"));
    });
});

// "Ask ReLive AI" is a placeholder link for now.
const aiButton = document.querySelector(".ai-button");

if (aiButton) {
    aiButton.addEventListener("click", function (event) {
        event.preventDefault();
        alert("ReLive AI is coming soon!");
    });
}


/* =========================================
   NAVBAR STATE (login / logout / icons)
========================================= */

const loginBtn = document.getElementById("login-btn");
const chatOpenBtn = document.getElementById("chat-open-btn");
const notificationsOpenBtn = document.getElementById("notifications-open-btn");
const myActivityNavLink = document.getElementById("my-activity-link");

function updateNavbar() {
    const loggedIn = Boolean(getToken());
    const user = getLoggedInUser();

    if (loginBtn) {
        loginBtn.textContent = loggedIn
            ? "Logout" + (user && user.name ? " (" + user.name.split(" ")[0] + ")" : "")
            : "Login";
    }

    if (myActivityNavLink) {
        // Let the stylesheet decide how it is displayed (inline on desktop,
        // a full-width row in the mobile menu); only hide it when logged out.
        myActivityNavLink.style.display = loggedIn ? "" : "none";

        const myActivityItem = myActivityNavLink.parentElement;

        if (myActivityItem && myActivityItem.tagName === "LI") {
            myActivityItem.hidden = !loggedIn;
        }
    }

    if (chatOpenBtn) chatOpenBtn.hidden = !loggedIn;
    if (notificationsOpenBtn) notificationsOpenBtn.hidden = !loggedIn;
}

if (loginBtn) {
    loginBtn.addEventListener("click", function (event) {
        event.preventDefault();

        if (getToken()) {
            logoutUser();
        } else {
            showPage(document.getElementById("auth-page"));
            showLoginForm();
        }
    });
}


/* =========================================
   LOGIN / REGISTER / EMAIL OTP
========================================= */

const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const otpForm = document.getElementById("otp-form");
const showRegisterBtn = document.getElementById("show-register-btn");
const showLoginBtn = document.getElementById("show-login-btn");
const restartRegisterBtn = document.getElementById("restart-register-btn");
const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const authMessage = document.getElementById("auth-message");

function showLoginForm() {
    if (loginForm) loginForm.hidden = false;
    if (registerForm) registerForm.hidden = true;
    if (otpForm) otpForm.hidden = true;
    if (authTitle) authTitle.textContent = "Login";
    if (authSubtitle) authSubtitle.textContent = "Login to continue your journey with ReLive.";
    showMessage(authMessage, "", "");
}

function showRegisterForm() {
    if (loginForm) loginForm.hidden = true;
    if (registerForm) registerForm.hidden = false;
    if (otpForm) otpForm.hidden = true;
    if (authTitle) authTitle.textContent = "Register";
    if (authSubtitle) authSubtitle.textContent = "Create your ReLive account with a verified Gmail address.";
    showMessage(authMessage, "", "");
}

function showOtpForm(email) {
    if (loginForm) loginForm.hidden = true;
    if (registerForm) registerForm.hidden = true;
    if (otpForm) otpForm.hidden = false;
    if (authTitle) authTitle.textContent = "Verify Your Gmail";
    if (authSubtitle) authSubtitle.textContent = "Enter the 6-digit code sent to " + email;
    showMessage(authMessage, "", "");
    const otpInput = document.getElementById("register-otp");
    if (otpInput) { otpInput.value = ""; otpInput.focus(); }
}

if (showRegisterBtn) showRegisterBtn.addEventListener("click", showRegisterForm);
if (showLoginBtn) showLoginBtn.addEventListener("click", showLoginForm);
if (restartRegisterBtn) restartRegisterBtn.addEventListener("click", showRegisterForm);

// Clears any leftover chat UI / state (used on login and logout).
function resetChatInterface() {
    if (typeof resetActiveConversation === "function") {
        resetActiveConversation();
    }

    chatList = [];

    const list = document.getElementById("chat-list");
    if (list) {
        list.replaceChildren();
        const hint = document.createElement("p");
        hint.textContent = "Your conversations will appear here.";
        list.appendChild(hint);
    }
}

if (registerForm) {
    registerForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const name = document.getElementById("register-name").value.trim();
        const email = document.getElementById("register-email").value.trim();
        const password = document.getElementById("register-password").value;
        const role = document.getElementById("register-role").value;

        try {
            const data = await apiRequest("/auth/register", {
                method: "POST",
                body: JSON.stringify({ name, email, password, role })
            });

            showOtpForm(data.email || email);
            showMessage(authMessage, data.message || "OTP sent. Check your Gmail inbox.", "green");

        } catch (error) {
            showMessage(authMessage, error.message, "red");
        }
    });
}

if (otpForm) {
    otpForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const email = document.getElementById("register-email").value.trim();
        const otp = document.getElementById("register-otp").value.trim();

        if (!/^[0-9]{6}$/.test(otp)) {
            showMessage(authMessage, "Please enter the 6-digit OTP.", "red");
            return;
        }

        try {
            const data = await apiRequest("/auth/verify-otp", {
                method: "POST",
                body: JSON.stringify({ email, otp })
            });

            otpForm.reset();
            registerForm.reset();
            showLoginForm();
            showMessage(authMessage, data.message || "Gmail verified. Registration successful! Please login.", "green");

        } catch (error) {
            showMessage(authMessage, error.message, "red");
        }
    });
}

if (loginForm) {
    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const email = document.getElementById("login-email").value.trim();
        const password = document.getElementById("login-password").value;

        try {
            const data = await apiRequest("/auth/login", {
                method: "POST",
                body: JSON.stringify({ email, password })
            });

            // Clear the previous account's real-time connection and chat state.
            if (socket) {
                socket.disconnect();
                socket = null;
            }
            resetChatInterface();

            localStorage.setItem("reliveToken", data.token);
            localStorage.setItem("reliveUser", JSON.stringify(data.user));

            loginForm.reset();

            updateNavbar();
            setupDashboardButton();
            connectSocket();

            await loadNotificationCount();

            alert("Login successful! Welcome to ReLive.");

            showPage(document.getElementById("home"));

        } catch (error) {
            showMessage(authMessage, error.message, "red");
        }
    });
}

/* =========================================
   LOGOUT
========================================= */

function logoutUser() {
    if (socket) {
        socket.disconnect();
        socket = null;
    }

    localStorage.removeItem("reliveToken");
    localStorage.removeItem("reliveUser");

    resetChatInterface();

    updateNavbar();
    removeDashboardButton();
    document.body.classList.remove("flow-open");

    const notificationCount = document.getElementById("notification-count");

    if (notificationCount) {
        notificationCount.hidden = true;
        notificationCount.textContent = "0";
    }

    alert("You have logged out successfully.");

    showPage(document.getElementById("home"));
}


/* =========================================
   GET STARTED AND PATH SELECTION
========================================= */

const getStartedBtns = document.querySelectorAll(".get-started-btn");
const reliveFlow = document.getElementById("relive-flow");
const flowBackBtn = document.getElementById("flow-back-btn");

getStartedBtns.forEach(function (button) {
    button.addEventListener("click", function (event) {
        event.preventDefault();

        showPage(reliveFlow);
        document.body.classList.add("flow-open");
    });
});

if (flowBackBtn) {
    flowBackBtn.addEventListener("click", function () {
        document.body.classList.remove("flow-open");
        showPage(document.getElementById("home"));
    });
}

document.querySelectorAll(".path-btn").forEach(function (button) {
    button.addEventListener("click", function () {
        let sectionId = "";

        if (button.classList.contains("reuse-btn")) {
            sectionId = "reuse-section";
        } else if (button.classList.contains("repair-btn")) {
            sectionId = "repair-section";
        } else if (button.classList.contains("scrap-btn")) {
            sectionId = "scrap-section";
        }

        if (sectionId) {
            showPage(document.getElementById(sectionId));
        }
    });
});

document.querySelectorAll(".path-section .path-back-btn").forEach(function (button) {
    button.addEventListener("click", function () {
        showPage(reliveFlow);
    });
});


/* =========================================
   REUSE / SELL - CREATE LISTING
========================================= */

const reuseSubmitBtn = document.getElementById("reuse-submit-btn");

if (reuseSubmitBtn) {
    reuseSubmitBtn.addEventListener("click", async function () {
        if (!requireLogin()) return;

        let photo = null;

        try {
            photo = getPhotoFile("reuse");
        } catch (photoError) {
            alert(photoError.message);
            return;
        }

        const name = document.getElementById("reuse-item-name").value.trim();
        const category = document.getElementById("reuse-category").value;
        const description = document.getElementById("reuse-description").value.trim();
        const price = Number(document.getElementById("reuse-price").value);
        const location = document.getElementById("reuse-location").value.trim();

        if (!name || !category || !description || !location ||
            document.getElementById("reuse-price").value === "" ||
            !Number.isFinite(price) || price < 0) {
            alert("Please enter valid details in all fields.");
            return;
        }

        try {
            const data = await apiRequest("/items", {
                method: "POST",
                body: buildRequestBody({
                    name,
                    category,
                    description,
                    price,
                    location
                }, photo)
            });

            alert(data.message || "Item listed successfully!");

            document.getElementById("reuse-item-name").value = "";
            document.getElementById("reuse-category").value = "";
            document.getElementById("reuse-description").value = "";
            document.getElementById("reuse-price").value = "";
            document.getElementById("reuse-location").value = "";
            resetPhotoPicker("reuse");

            showPage(document.getElementById("my-activity-page"));
            loadMyActivity("items");

        } catch (error) {
            alert(error.message);
        }
    });
}


/* =========================================
   REPAIR REQUEST
========================================= */

const repairSubmitBtn = document.getElementById("repair-submit-btn");

if (repairSubmitBtn) {
    repairSubmitBtn.addEventListener("click", async function () {
        if (!requireLogin()) return;

        let photo = null;

        try {
            photo = getPhotoFile("repair");
        } catch (photoError) {
            alert(photoError.message);
            return;
        }

        const itemName = document.getElementById("repair-item-name").value.trim();
        const category = document.getElementById("repair-category").value;
        const description = document.getElementById("repair-description").value.trim();
        const location = document.getElementById("repair-location").value.trim();

        if (!itemName || !category || !description || !location) {
            alert("Please fill in all the fields.");
            return;
        }

        try {
            const data = await apiRequest("/repairs", {
                method: "POST",
                body: buildRequestBody({
                    itemName,
                    category,
                    description,
                    location
                }, photo)
            });

            alert(data.message || "Repair request submitted successfully!");

            document.getElementById("repair-item-name").value = "";
            document.getElementById("repair-category").value = "";
            document.getElementById("repair-description").value = "";
            document.getElementById("repair-location").value = "";
            resetPhotoPicker("repair");

            showPage(document.getElementById("my-activity-page"));
            loadMyActivity("repairs");

        } catch (error) {
            alert(error.message);
        }
    });
}


/* =========================================
   SCRAP REQUEST
========================================= */

const scrapSubmitBtn = document.getElementById("scrap-submit-btn");

if (scrapSubmitBtn) {
    scrapSubmitBtn.addEventListener("click", async function () {
        if (!requireLogin()) return;

        let photo = null;

        try {
            photo = getPhotoFile("scrap");
        } catch (photoError) {
            alert(photoError.message);
            return;
        }

        const category = document.getElementById("scrap-category").value;
        const quantity = Number(document.getElementById("scrap-quantity").value);
        const unit = document.getElementById("scrap-unit").value;
        const location = document.getElementById("scrap-location").value.trim();

        if (!category || !location || !Number.isFinite(quantity) || quantity <= 0) {
            alert("Please enter valid scrap request details.");
            return;
        }

        try {
            const data = await apiRequest("/scrap", {
                method: "POST",
                body: buildRequestBody({
                    category,
                    quantity,
                    unit,
                    location
                }, photo)
            });

            alert(data.message || "Scrap pickup request submitted successfully!");

            document.getElementById("scrap-category").value = "";
            document.getElementById("scrap-quantity").value = "";
            document.getElementById("scrap-unit").value = "kg";
            document.getElementById("scrap-location").value = "";
            resetPhotoPicker("scrap");

            showPage(document.getElementById("my-activity-page"));
            loadMyActivity("scrap");

        } catch (error) {
            alert(error.message);
        }
    });
}


/* =========================================
   MARKETPLACE
========================================= */

const itemsContainer = document.getElementById("items-container");
const searchInput = document.getElementById("search-input");
const categoryFilter = document.getElementById("category-filter");
const sortFilter = document.getElementById("sort-filter");

const itemModal = document.getElementById("item-modal");
const closeModalBtn = document.getElementById("close-modal");
const modalItemDetails = document.getElementById("modal-item-details");

const categoryIcons = {
    books: "📚",
    furniture: "🪑",
    electronics: "📱",
    bicycles: "🚲",
    bicycle: "🚲",
    other: "📦"
};

async function loadItems() {
    if (!itemsContainer) return;

    itemsContainer.textContent = "Loading items...";

    try {
        const data = await apiRequest("/items");

        allItems = Array.isArray(data.items) ? data.items : [];
        renderItems();
        renderExploreRecent();

    } catch (error) {
        console.error("Marketplace error:", error);
        itemsContainer.textContent = error.message || "Unable to load items.";
    }
}

function renderExploreRecent() {
    const wrapper = document.getElementById("explore-recent");
    const grid = document.getElementById("explore-recent-grid");

    if (!wrapper || !grid) return;

    const recent = allItems
        .slice()
        .sort(function (a, b) {
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        })
        .slice(0, 4);

    grid.replaceChildren();

    if (!recent.length) {
        wrapper.hidden = true;
        return;
    }

    wrapper.hidden = false;

    recent.forEach(function (item) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "explore-recent-card";
        card.addEventListener("click", function () {
            openItemDetails(item);
        });

        const icon = document.createElement("div");
        icon.className = "explore-recent-icon";
        icon.textContent = categoryIcons[(item.category || "").toLowerCase()] || "📦";

        const photo = createPhotoElement(item, "explore-recent-photo", item.name);

        if (photo) {
            photo.addEventListener("error", function () {
                photo.replaceWith(icon);
            });

            card.appendChild(photo);
        } else {
            card.appendChild(icon);
        }

        const info = document.createElement("div");
        info.className = "explore-recent-info";

        const name = document.createElement("strong");
        name.textContent = item.name || "Unnamed item";

        const price = document.createElement("span");
        price.textContent = "₹" + Number(item.price || 0).toLocaleString("en-IN");

        info.append(name, price);
        card.appendChild(info);

        grid.appendChild(card);
    });
}

function getFilteredItems() {
    let filtered = [...allItems];

    const searchText = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    if (searchText) {
        filtered = filtered.filter(item =>
            (item.name || "").toLowerCase().includes(searchText) ||
            (item.description || "").toLowerCase().includes(searchText) ||
            (item.location || "").toLowerCase().includes(searchText)
        );
    }

    const selectedCategory = categoryFilter
        ? categoryFilter.value
        : "all";

    if (selectedCategory !== "all") {
        filtered = filtered.filter(item =>
            (item.category || "").toLowerCase() === selectedCategory
        );
    }

    const sort = sortFilter ? sortFilter.value : "newest";

    if (sort === "low-high") {
        filtered.sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sort === "high-low") {
        filtered.sort((a, b) => Number(b.price) - Number(a.price));
    } else {
        filtered.sort((a, b) =>
            new Date(b.createdAt) - new Date(a.createdAt)
        );
    }

    return filtered;
}

function renderItems() {
    if (!itemsContainer) return;

    const filtered = getFilteredItems();
    itemsContainer.innerHTML = "";

    if (filtered.length === 0) {
        const message = document.createElement("p");
        message.className = "marketplace-empty";
        message.textContent = allItems.length === 0
            ? "No items listed yet. Be the first to list an item!"
            : "No items match your search or filters.";

        itemsContainer.appendChild(message);
        return;
    }

    filtered.forEach(function (item) {
        const card = document.createElement("article");
        card.className = "marketplace-card";

        const icon = document.createElement("div");
        icon.className = "marketplace-item-icon";
        icon.textContent = categoryIcons[(item.category || "").toLowerCase()] || "📦";

        const details = document.createElement("div");
        details.className = "marketplace-item-details";

        const name = document.createElement("h3");
        name.textContent = item.name || "Unnamed item";

        const category = document.createElement("span");
        category.className = "item-category";
        category.textContent = item.category || "Other";

        const description = document.createElement("p");
        description.textContent = item.description || "";

        const price = document.createElement("strong");
        price.textContent = "₹" + Number(item.price || 0).toLocaleString("en-IN");

        const location = document.createElement("small");
        location.textContent = "📍 " + (item.location || "Location not provided");

        const detailsButton = document.createElement("button");
        detailsButton.type = "button";
        detailsButton.className = "view-details-btn";
        detailsButton.textContent = "View Details";
        detailsButton.addEventListener("click", function () {
            openItemDetails(item);
        });

        details.append(
            name,
            category,
            description,
            price,
            location,
            detailsButton
        );

        const photo = createPhotoElement(item, "marketplace-item-photo", item.name);

        if (photo) {
            // If the picture can't load, fall back to the category emoji.
            photo.addEventListener("error", function () {
                photo.replaceWith(icon);
            });

            card.append(photo, details);
        } else {
            card.append(icon, details);
        }

        itemsContainer.appendChild(card);
    });
}/* =========================================
   ITEM DETAILS
========================================= */

function openItemDetails(item) {
    if (!itemModal || !modalItemDetails) return;

    modalItemDetails.innerHTML = "";

    const icon = document.createElement("div");
    icon.className = "modal-item-icon";
    icon.textContent = categoryIcons[(item.category || "").toLowerCase()] || "📦";

    const name = document.createElement("h2");
    name.id = "modal-item-title";
    name.textContent = item.name || "Item";

    const category = document.createElement("span");
    category.className = "item-category";
    category.textContent = item.category || "Other";

    const description = document.createElement("p");
    description.textContent = item.description || "";

    const price = document.createElement("strong");
    price.textContent = "₹" + Number(item.price || 0).toLocaleString("en-IN");

    const location = document.createElement("small");
    location.textContent = "📍 " + (item.location || "");

    const modalPhoto = createPhotoElement(item, "modal-item-photo", item.name);

    if (modalPhoto) {
        modalPhoto.addEventListener("error", function () {
            modalPhoto.replaceWith(icon);
        });

        modalItemDetails.append(modalPhoto, name, category, description, price, location);
    } else {
        modalItemDetails.append(icon, name, category, description, price, location);
    }

    const user = getLoggedInUser();
    const ownerId = getId(item.user);
    const currentUserId = user ? getId(user) : null;
    const isOwner = ownerId && currentUserId &&
        String(ownerId) === String(currentUserId);

    if (isOwner) {
        const note = document.createElement("p");
        note.textContent = "This is your listing.";
        modalItemDetails.appendChild(note);
    } else {
        const chatButton = document.createElement("button");
        chatButton.type = "button";
        chatButton.className = "primary-btn";
        chatButton.textContent = "💬 Chat with Seller";
        chatButton.addEventListener("click", function () {
            startItemChat(item);
        });

        modalItemDetails.appendChild(chatButton);

        const purchaseButton = document.createElement("button");
        purchaseButton.type = "button";
        purchaseButton.className = "purchase-request-btn";
        purchaseButton.textContent = "Request to Buy";
        purchaseButton.addEventListener("click", function () {
            sendPurchaseRequest(item);
        });

        modalItemDetails.appendChild(purchaseButton);
    }

    itemModal.classList.add("active");
    itemModal.setAttribute("aria-hidden", "false");
}

function closeItemDetails() {
    if (!itemModal) return;
    itemModal.classList.remove("active");
    itemModal.setAttribute("aria-hidden", "true");
}

if (closeModalBtn) {
    closeModalBtn.addEventListener("click", closeItemDetails);
}

if (itemModal) {
    itemModal.addEventListener("click", function (event) {
        if (event.target === itemModal) closeItemDetails();
    });
}

document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeItemDetails();
});


/* =========================================
   PURCHASE REQUEST
========================================= */

async function sendPurchaseRequest(item) {
    if (!requireLogin()) return;

    const message = prompt(
        "Add a message for the seller (optional):",
        "Hi, I am interested in buying this item."
    );

    if (message === null) return;

    try {
        const data = await apiRequest("/purchase-requests", {
            method: "POST",
            body: JSON.stringify({
                itemId: item._id,
                message: message.trim()
            })
        });

        alert(data.message || "Purchase request sent successfully.");
        closeItemDetails();
        loadItems();

    } catch (error) {
        alert(error.message);
    }
}


/* =========================================
   MARKETPLACE FILTER EVENTS
========================================= */

if (searchInput) {
    searchInput.addEventListener("input", renderItems);
}

if (categoryFilter) {
    categoryFilter.addEventListener("change", renderItems);
}

if (sortFilter) {
    sortFilter.addEventListener("change", renderItems);
}

const browseAllItemsBtn = document.getElementById("browse-all-items-btn");
const backToExploreBtn = document.getElementById("back-to-explore-btn");

if (browseAllItemsBtn) {
    browseAllItemsBtn.addEventListener("click", function () {
        if (categoryFilter) categoryFilter.value = "all";
        if (searchInput) searchInput.value = "";
        if (sortFilter) sortFilter.value = "newest";

        showPage(document.getElementById("marketplace-page"));
        loadItems();
    });
}

if (backToExploreBtn) {
    backToExploreBtn.addEventListener("click", function () {
        showPage(document.getElementById("explore"));
    });
}

document.querySelectorAll(".category-card").forEach(function (card) {
    card.addEventListener("click", function (event) {
        event.preventDefault();

        const heading = card.querySelector("h3");

        if (heading && categoryFilter) {
            const category = heading.textContent.trim().toLowerCase();
            categoryFilter.value = category;
            if (searchInput) searchInput.value = "";

            showPage(document.getElementById("marketplace-page"));
            loadItems();
        }
    });
});


/* =========================================
   MY ACTIVITY PAGE
========================================= */

const myActivityLink = document.getElementById("my-activity-link");
const activityBackBtn = document.getElementById("activity-back-btn");
const activityContent = document.getElementById("activity-content");
const activityTabsContainer = document.querySelector(".activity-tabs");

function ensurePurchaseTab() {
    if (!activityTabsContainer) return;

    let tab = activityTabsContainer.querySelector('[data-type="purchases"]');

    if (!tab) {
        tab = document.createElement("button");
        tab.type = "button";
        tab.className = "activity-tab";
        tab.dataset.type = "purchases";
        tab.textContent = "Purchase Requests";
        activityTabsContainer.appendChild(tab);
    }

    return tab;
}

const purchaseTab = ensurePurchaseTab();

if (myActivityLink) {
    myActivityLink.addEventListener("click", function (event) {
        event.preventDefault();

        if (!requireLogin()) return;

        showPage(document.getElementById("my-activity-page"));
        loadMyActivity("items");
    });
}

if (activityBackBtn) {
    activityBackBtn.addEventListener("click", function () {
        showPage(document.getElementById("home"));
    });
}

function activateActivityTab(tab) {
    document.querySelectorAll(".activity-tab").forEach(function (button) {
        button.classList.remove("active");
    });

    tab.classList.add("active");
    loadMyActivity(tab.dataset.type);
}

document.querySelectorAll(".activity-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
        activateActivityTab(tab);
    });
});

if (purchaseTab) {
    purchaseTab.addEventListener("click", function () {
        activateActivityTab(purchaseTab);
    });
}

async function loadMyActivity(type) {
    if (!activityContent) return;
    if (!requireLogin()) return;

    currentActivityType = type;
    activityContent.textContent = "Loading your activity...";

    const endpoints = {
        items: "/items/my",
        repairs: "/repairs/my",
        scrap: "/scrap/my",
        purchases: "/purchase-requests/my"
    };

    try {
        const data = await apiRequest(endpoints[type]);

        const records = type === "items"
            ? (data.items || [])
            : (data.requests || []);

        renderMyActivity(records, type);

    } catch (error) {
        activityContent.textContent = error.message;
    }
}

function createStatusBadge(status) {
    const badge = document.createElement("span");
    badge.className = "activity-status-badge";
    badge.textContent = status || "Pending";
    badge.dataset.status = (status || "pending").toLowerCase().replace(/\s+/g, "-");
    return badge;
}

function renderMyActivity(records, type) {
    if (!activityContent) return;

    activityContent.innerHTML = "";

    if (type === "purchases") {
        renderPurchaseRequests(records);
        return;
    }

    if (!records.length) {
        const empty = document.createElement("p");
        empty.className = "activity-empty";

        const messages = {
            items: "You haven't listed any items yet.",
            repairs: "You haven't submitted any repair requests yet.",
            scrap: "You haven't submitted any scrap requests yet."
        };

        empty.textContent = messages[type] || "No activity found.";
        activityContent.appendChild(empty);
        return;
    }

    records.forEach(function (record) {
        const card = document.createElement("article");
        card.className = "activity-card";

        const cardPhoto = createPhotoElement(
            record,
            "activity-photo",
            record.name || record.itemName || "Photo"
        );

        if (cardPhoto) {
            cardPhoto.addEventListener("error", function () {
                cardPhoto.remove();
            });

            card.appendChild(cardPhoto);
        }

        const title = document.createElement("h3");
        const category = document.createElement("span");
        category.className = "activity-category";

        const description = document.createElement("p");
        const location = document.createElement("small");
        location.textContent = "📍 " + (record.location || "Location not provided");

        if (type === "items") {
            title.textContent = record.name || "Untitled listing";
            category.textContent = record.category || "Other";
            description.textContent = record.description || "";

            const price = document.createElement("strong");
            price.textContent = "₹" + Number(record.price || 0).toLocaleString("en-IN");

            card.append(title, category, description, price, location);

            const controls = document.createElement("div");
            controls.className = "activity-status-controls";

            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "activity-status-btn";
            editButton.textContent = "Edit Listing";
            editButton.disabled = record.status === "Sold" ||
                record.status === "Reserved";

            editButton.addEventListener("click", function () {
                editMyListing(record);
            });

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "activity-status-btn";
            deleteButton.textContent = "Delete Listing";

            deleteButton.addEventListener("click", function () {
                deleteMyListing(record._id);
            });

            controls.append(editButton, deleteButton);
            card.appendChild(controls);

        } else if (type === "repairs") {
            title.textContent = record.itemName || "Repair Request";
            category.textContent = record.category || "";
            description.textContent = record.description || "";

            card.append(title, category, description, location);

            if (record.provider) {
                const provider = document.createElement("p");
                provider.textContent = "Provider: " +
                    (record.provider.name || "Assigned");
                card.appendChild(provider);
            }

            if (record.estimatedCost !== undefined &&
                record.estimatedCost !== null) {
                const cost = document.createElement("p");
                cost.textContent = "Estimated cost: ₹" + record.estimatedCost;
                card.appendChild(cost);
            }

            if (record.providerMessage) {
                const message = document.createElement("p");
                message.textContent = "Provider message: " + record.providerMessage;
                card.appendChild(message);
            }

        } else {
            title.textContent = "Scrap Pickup Request";
            category.textContent = record.category || "";
            description.textContent =
                "Quantity: " + record.quantity + " " + (record.unit || "");

            card.append(title, category, description, location);

            if (record.collector) {
                const collector = document.createElement("p");
                collector.textContent = "Collector: " +
                    (record.collector.name || "Assigned");
                card.appendChild(collector);
            }

            if (record.estimatedAmount !== undefined &&
                record.estimatedAmount !== null) {
                const amount = document.createElement("p");
                amount.textContent = "Estimated amount: ₹" + record.estimatedAmount;
                card.appendChild(amount);
            }

            if (record.scheduledPickupAt) {
                const pickup = document.createElement("p");
                pickup.textContent = "Pickup: " + formatDate(record.scheduledPickupAt);
                card.appendChild(pickup);
            }

            if (record.collectorMessage) {
                const message = document.createElement("p");
                message.textContent = "Collector message: " + record.collectorMessage;
                card.appendChild(message);
            }
        }

        const statusRow = document.createElement("div");
        statusRow.className = "activity-status-row";

        const statusLabel = document.createElement("span");
        statusLabel.className = "activity-status-label";
        statusLabel.textContent = "Status";

        statusRow.append(statusLabel, createStatusBadge(record.status));
        card.appendChild(statusRow);

        const date = document.createElement("small");
        date.className = "activity-date";
        date.textContent = "Submitted: " + formatDate(record.createdAt);
        card.appendChild(date);

        if (type === "items") {
            addItemStatusControls(card, record);
        } else if (type === "repairs" || type === "scrap") {
            addCustomerRequestControls(card, record, type);

            const assignedPerson = type === "repairs"
                ? record.provider
                : record.collector;

            if (assignedPerson && ["Accepted", "In Progress", "Pickup Scheduled", "Picked Up", "Completed"].includes(record.status)) {
                const chatButton = document.createElement("button");
                chatButton.type = "button";
                chatButton.className = "activity-status-btn";
                chatButton.textContent = type === "repairs"
                    ? "Chat with Repair Provider"
                    : "Chat with Scrap Collector";
                chatButton.addEventListener("click", function () {
                    openRelatedChat(type === "repairs" ? "repair" : "scrap", record._id);
                });
                card.appendChild(chatButton);
            }
        }

        activityContent.appendChild(card);
    });
}/* =========================================
   LISTING STATUS CONTROLS
========================================= */

function addItemStatusControls(card, item) {
    const transitions = {
        Available: ["Reserved", "Sold"],
        Reserved: ["Available", "Sold"],
        Sold: []
    };

    const options = transitions[item.status || "Available"] || [];
    if (!options.length) return;

    const controls = document.createElement("div");
    controls.className = "activity-status-controls";

    const select = document.createElement("select");
    select.className = "activity-status-select";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Update listing status...";
    select.appendChild(placeholder);

    options.forEach(function (status) {
        const option = document.createElement("option");
        option.value = status;
        option.textContent = status;
        select.appendChild(option);
    });

    const button = document.createElement("button");
    button.type = "button";
    button.className = "activity-status-btn";
    button.textContent = "Update";

    button.addEventListener("click", function () {
        if (!select.value) {
            alert("Please select a status.");
            return;
        }

        updateActivityStatus("items", item._id, select.value);
    });

    controls.append(select, button);
    card.appendChild(controls);
}


/* =========================================
   CUSTOMER REQUEST CONTROLS
========================================= */

function addCustomerRequestControls(card, record, type) {
    const user = getLoggedInUser();
    const userId = user ? String(getId(user)) : "";
    const isOwner = String(getId(record.user)) === userId;

    if (!isOwner) return;

    const canCancel = ["Pending", "Accepted"].includes(record.status);
    if (!canCancel) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "activity-status-btn";
    button.textContent = "Cancel Request";

    button.addEventListener("click", function () {
        if (!confirm("Are you sure you want to cancel this request?")) return;
        updateActivityStatus(type, record._id, "Cancelled");
    });

    const controls = document.createElement("div");
    controls.className = "activity-status-controls";
    controls.appendChild(button);
    card.appendChild(controls);
}


/* =========================================
   PURCHASE REQUESTS
========================================= */

function renderPurchaseRequests(records) {
    if (!activityContent) return;

    activityContent.innerHTML = "";

    if (!records.length) {
        const empty = document.createElement("p");
        empty.className = "activity-empty";
        empty.textContent = "You have no purchase requests yet.";
        activityContent.appendChild(empty);
        return;
    }

    const user = getLoggedInUser();
    const currentUserId = user ? String(getId(user)) : "";

    records.forEach(function (request) {
        const card = document.createElement("article");
        card.className = "activity-card";

        const item = request.item || request.itemSnapshot || {};
        const buyer = request.buyer || {};
        const seller = request.seller || {};

        const isBuyer = String(getId(buyer)) === currentUserId;

        const title = document.createElement("h3");
        title.textContent = item.name || "Marketplace Item";

        const role = document.createElement("span");
        role.className = "activity-category";
        role.textContent = isBuyer
            ? "Your request to: " + (seller.name || "Seller")
            : "Request from: " + (buyer.name || "Buyer");

        const price = document.createElement("p");
        price.textContent = item.price !== undefined
            ? "Item price: ₹" + Number(item.price).toLocaleString("en-IN")
            : "";

        const message = document.createElement("p");
        message.textContent = request.message || "No message added.";

        const statusRow = document.createElement("div");
        statusRow.className = "activity-status-row";

        const statusLabel = document.createElement("span");
        statusLabel.className = "activity-status-label";
        statusLabel.textContent = "Status";

        statusRow.append(statusLabel, createStatusBadge(request.status));

        const date = document.createElement("small");
        date.className = "activity-date";
        date.textContent = "Requested: " + formatDate(request.createdAt);

        card.append(title, role, price, message, statusRow, date);

        const availableActions = isBuyer
            ? (["Pending", "Accepted"].includes(request.status) ? ["Cancelled"] : [])
            : (request.status === "Pending"
                ? ["Accepted", "Rejected"]
                : request.status === "Accepted" ? ["Completed"] : []);

        if (availableActions.length) {
            const controls = document.createElement("div");
            controls.className = "activity-status-controls";

            const select = document.createElement("select");
            select.className = "activity-status-select";

            const placeholder = document.createElement("option");
            placeholder.value = "";
            placeholder.textContent = "Choose action...";
            select.appendChild(placeholder);

            availableActions.forEach(function (action) {
                const option = document.createElement("option");
                option.value = action;
                option.textContent = action;
                select.appendChild(option);
            });

            const button = document.createElement("button");
            button.type = "button";
            button.className = "activity-status-btn";
            button.textContent = "Update";

            button.addEventListener("click", function () {
                if (!select.value) {
                    alert("Please choose an action.");
                    return;
                }
                updateActivityStatus("purchases", request._id, select.value);
            });

            controls.append(select, button);
            card.appendChild(controls);
        }

        if (isBuyer && request.status === "Accepted") {
            const chatButton = document.createElement("button");
            chatButton.type = "button";
            chatButton.className = "activity-status-btn";
            chatButton.textContent = "Chat with Seller";

            chatButton.addEventListener("click", function () {
                openExistingItemChat(getId(request.item), getId(seller));
            });

            card.appendChild(chatButton);
        }

        activityContent.appendChild(card);
    });
}


/* =========================================
   EDIT LISTING
========================================= */

async function editMyListing(item) {
    if (["Sold", "Reserved"].includes(item.status)) {
        alert("Sold or reserved listings cannot be edited.");
        return;
    }

    const name = prompt("Item name:", item.name);
    if (name === null) return;

    const category = prompt("Category:", item.category);
    if (category === null) return;

    const description = prompt("Description:", item.description);
    if (description === null) return;

    const priceText = prompt("Price (₹):", item.price);
    if (priceText === null) return;

    const location = prompt("Location:", item.location);
    if (location === null) return;

    const price = Number(priceText);

    if (!name.trim() || !category.trim() || !description.trim() ||
        !location.trim() || priceText.trim() === "" ||
        !Number.isFinite(price) || price < 0) {
        alert("Please enter valid listing details.");
        return;
    }

    try {
        const data = await apiRequest("/items/" + item._id, {
            method: "PUT",
            body: JSON.stringify({
                name: name.trim(),
                category: category.trim(),
                description: description.trim(),
                price,
                location: location.trim()
            })
        });

        alert(data.message || "Listing updated successfully.");
        loadMyActivity("items");
        loadItems();

    } catch (error) {
        alert(error.message);
    }
}


/* =========================================
   DELETE LISTING
========================================= */

async function deleteMyListing(itemId) {
    if (!confirm("Are you sure you want to delete this listing?")) return;

    try {
        const data = await apiRequest("/items/" + itemId, {
            method: "DELETE"
        });

        alert(data.message || "Listing deleted successfully.");
        loadMyActivity("items");
        loadItems();

    } catch (error) {
        alert(error.message);
    }
}


/* =========================================
   UPDATE ACTIVITY STATUS
========================================= */

async function updateActivityStatus(type, recordId, newStatus) {
    const endpoints = {
        items: "/items/",
        repairs: "/repairs/",
        scrap: "/scrap/",
        purchases: "/purchase-requests/"
    };

    try {
        const data = await apiRequest(
            endpoints[type] + recordId + "/status",
            {
                method: "PATCH",
                body: JSON.stringify({ status: newStatus })
            }
        );

        alert(data.message || "Status updated successfully.");
        loadMyActivity(type);
        loadItems();

    } catch (error) {
        alert(error.message);
    }
}


/* =========================================
   ROLE-BASED DASHBOARD
========================================= */

const dashboardSection = document.getElementById("role-dashboard");
const dashboardTitle = document.getElementById("dashboard-title");
const dashboardDescription = document.getElementById("dashboard-description");
const dashboardContent = document.getElementById("dashboard-content");
const dashboardBackBtn = document.getElementById("dashboard-back-btn");

function openRoleDashboard() {
    if (!requireLogin()) return;

    const user = getLoggedInUser();
    if (!user) return;

    showPage(dashboardSection);

    const role = user.role;

    if (role === "repair_provider") {
        dashboardTitle.textContent = "Repair Provider Dashboard";
        dashboardDescription.textContent =
            "View incoming repair requests and manage your assigned work.";
        loadProviderDashboard("repairs");

    } else if (role === "scrap_collector") {
        dashboardTitle.textContent = "Scrap Collector Dashboard";
        dashboardDescription.textContent =
            "Manage scrap collection requests and pickup schedules.";
        loadProviderDashboard("scrap");

    } else {
        dashboardTitle.textContent = "My Dashboard";
        dashboardDescription.textContent =
            "Manage your listings, purchases and requests.";
        loadUserDashboard();
    }
}

if (dashboardBackBtn) {
    dashboardBackBtn.addEventListener("click", function () {
        showPage(document.getElementById("home"));
    });
}

async function loadUserDashboard() {
    if (!dashboardContent) return;

    dashboardContent.innerHTML = "";

    const actions = [
        {
            title: "My Activity",
            description: "View your listings, purchases and service requests.",
            button: "Open My Activity",
            action: function () {
                showPage(document.getElementById("my-activity-page"));
                loadMyActivity("items");
            }
        },
        {
            title: "My Chats",
            description: "Continue conversations with buyers and sellers.",
            button: "Open Chats",
            action: openChatPage
        },
        {
            title: "Notifications",
            description: "Check your latest ReLive updates.",
            button: "View Notifications",
            action: openNotificationsPage
        }
    ];

    actions.forEach(function (item) {
        const card = document.createElement("article");
        card.className = "activity-card";

        const title = document.createElement("h3");
        title.textContent = item.title;

        const description = document.createElement("p");
        description.textContent = item.description;

        const button = document.createElement("button");
        button.type = "button";
        button.className = "primary-btn";
        button.textContent = item.button;
        button.addEventListener("click", item.action);

        card.append(title, description, button);
        dashboardContent.appendChild(card);
    });
}


/* =========================================
   PROVIDER DASHBOARD
========================================= */

async function loadProviderDashboard(type) {
    if (!dashboardContent) return;

    dashboardContent.innerHTML = "<p>Loading requests...</p>";

    const incomingEndpoint = type === "repairs"
        ? "/repairs/provider/incoming"
        : "/scrap/collector/incoming";

    const myEndpoint = type === "repairs" ? "/repairs/my" : "/scrap/my";
    const user = getLoggedInUser();
    const userId = user ? String(getId(user)) : "";

    try {
        const [incomingData, myData] = await Promise.all([
            apiRequest(incomingEndpoint),
            apiRequest(myEndpoint)
        ]);

        const incoming = incomingData.requests || [];
        const myRecords = myData.requests || [];

        const assigned = myRecords.filter(function (record) {
            const assignedTo = type === "repairs"
                ? getId(record.provider)
                : getId(record.collector);

            return assignedTo && String(assignedTo) === userId;
        });

        const combined = new Map();

        incoming.concat(assigned).forEach(function (record) {
            combined.set(String(record._id), record);
        });

        const records = Array.from(combined.values()).sort(function (a, b) {
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });

        dashboardContent.innerHTML = "";

        if (!records.length) {
            dashboardContent.textContent =
                "There are no incoming or assigned requests right now.";
            return;
        }

        records.forEach(function (record) {
            renderProviderRequest(record, type);
        });

    } catch (error) {
        dashboardContent.textContent = error.message;
    }
}function renderProviderRequest(record, type) {
    const card = document.createElement("article");
    card.className = "activity-card";

    const requestPhoto = createPhotoElement(
        record,
        "activity-photo",
        record.itemName || "Photo"
    );

    if (requestPhoto) {
        requestPhoto.addEventListener("error", function () {
            requestPhoto.remove();
        });

        card.appendChild(requestPhoto);
    }

    const title = document.createElement("h3");
    title.textContent = type === "repairs"
        ? (record.itemName || "Repair Request")
        : "Scrap Pickup Request";

    const category = document.createElement("span");
    category.className = "activity-category";
    category.textContent = record.category || "";

    const description = document.createElement("p");
    description.textContent = record.description ||
        ("Quantity: " + record.quantity + " " + (record.unit || ""));

    const location = document.createElement("p");
    location.textContent = "📍 " + (record.location || "Not provided");

    const requester = document.createElement("p");
    requester.textContent = "Requested by: " +
        ((record.user && record.user.name) || "User");

    const status = document.createElement("div");
    status.className = "activity-status-row";
    status.append(createStatusBadge(record.status));

    const date = document.createElement("small");
    date.textContent = "Submitted: " + formatDate(record.createdAt);

    card.append(title, category, description, location, requester, status, date);

    if (type === "repairs") {
        addRepairProviderControls(card, record);
    } else {
        addScrapCollectorControls(card, record);
    }

    const currentUser = getLoggedInUser();
    const currentUserId = currentUser ? String(getId(currentUser)) : "";

    const assignedToCurrentUser = type === "repairs"
        ? String(getId(record.provider)) === currentUserId
        : String(getId(record.collector)) === currentUserId;

    if (assignedToCurrentUser && record.status !== "Rejected") {
        const chatButton = document.createElement("button");
        chatButton.type = "button";
        chatButton.className = "activity-status-btn";
        chatButton.textContent = "Chat with Customer";

        chatButton.addEventListener("click", function () {
            openRelatedChat(
                type === "repairs" ? "repair" : "scrap",
                record._id
            );
        });

        card.appendChild(chatButton);
    }

    dashboardContent.appendChild(card);
}


/* =========================================
   REPAIR PROVIDER ACTIONS
========================================= */

function addRepairProviderControls(card, record) {
    const controls = document.createElement("div");
    controls.className = "activity-status-controls";

    if (record.status === "Pending" && !record.provider) {
        const accept = document.createElement("button");
        accept.type = "button";
        accept.className = "activity-status-btn";
        accept.textContent = "Accept Request";

        accept.addEventListener("click", function () {
            updateProviderRequest("repairs", record._id, "Accepted");
        });

        const reject = document.createElement("button");
        reject.type = "button";
        reject.className = "activity-status-btn";
        reject.textContent = "Reject";

        reject.addEventListener("click", function () {
            updateProviderRequest("repairs", record._id, "Rejected");
        });

        controls.append(accept, reject);
        card.appendChild(controls);
        return;
    }

    if (record.status === "Accepted" || record.status === "In Progress") {
        const nextStatus = record.status === "Accepted"
            ? "In Progress"
            : "Completed";

        const button = document.createElement("button");
        button.type = "button";
        button.className = "activity-status-btn";
        button.textContent = nextStatus;

        button.addEventListener("click", function () {
            updateProviderRequest("repairs", record._id, nextStatus);
        });

        controls.appendChild(button);
        card.appendChild(controls);
    }
}


/* =========================================
   SCRAP COLLECTOR ACTIONS
========================================= */

function addScrapCollectorControls(card, record) {
    const controls = document.createElement("div");
    controls.className = "activity-status-controls";

    if (record.status === "Pending" && !record.collector) {
        const accept = document.createElement("button");
        accept.type = "button";
        accept.className = "activity-status-btn";
        accept.textContent = "Accept Request";

        accept.addEventListener("click", function () {
            updateProviderRequest("scrap", record._id, "Accepted");
        });

        const reject = document.createElement("button");
        reject.type = "button";
        reject.className = "activity-status-btn";
        reject.textContent = "Reject";

        reject.addEventListener("click", function () {
            updateProviderRequest("scrap", record._id, "Rejected");
        });

        controls.append(accept, reject);
        card.appendChild(controls);
        return;
    }

    if (record.status === "Accepted") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "activity-status-btn";
        button.textContent = "Schedule Pickup";

        button.addEventListener("click", function () {
            const date = prompt(
                "Enter pickup date and time (example: 2026-12-01T10:00):"
            );

            if (!date) return;

            const pickupDate = new Date(date);

            if (Number.isNaN(pickupDate.getTime())) {
                alert("Please enter a valid pickup date and time.");
                return;
            }

            const estimatedAmount = prompt(
                "Estimated amount in rupees (optional):",
                ""
            );

            if (estimatedAmount !== null && estimatedAmount.trim() !== "" &&
                (!Number.isFinite(Number(estimatedAmount)) ||
                    Number(estimatedAmount) < 0)) {
                alert("Please enter a valid estimated amount.");
                return;
            }

            updateProviderRequest("scrap", record._id, "Pickup Scheduled", {
                scheduledPickupAt: pickupDate.toISOString(),
                estimatedAmount: estimatedAmount === null ||
                    estimatedAmount.trim() === ""
                    ? undefined
                    : Number(estimatedAmount)
            });
        });

        controls.appendChild(button);

    } else if (record.status === "Pickup Scheduled") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "activity-status-btn";
        button.textContent = "Mark Picked Up";

        button.addEventListener("click", function () {
            const actualQuantity = prompt(
                "Enter actual quantity collected (optional):",
                record.quantity || ""
            );

            updateProviderRequest("scrap", record._id, "Picked Up", {
                actualQuantity: actualQuantity === ""
                    ? undefined
                    : Number(actualQuantity)
            });
        });

        controls.appendChild(button);

    } else if (record.status === "Picked Up") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "activity-status-btn";
        button.textContent = "Complete Request";

        button.addEventListener("click", function () {
            updateProviderRequest("scrap", record._id, "Completed");
        });

        controls.appendChild(button);
    }

    if (controls.children.length) {
        card.appendChild(controls);
    }
}


/* =========================================
   PROVIDER REQUEST UPDATE
========================================= */

async function updateProviderRequest(type, requestId, status, extra = {}) {
    const endpoint = type === "repairs" ? "/repairs/" : "/scrap/";

    const body = {
        status,
        ...extra
    };

    try {
        const data = await apiRequest(endpoint + requestId + "/status", {
            method: "PATCH",
            body: JSON.stringify(body)
        });

        alert(data.message || "Request updated successfully.");
        loadProviderDashboard(type);

    } catch (error) {
        alert(error.message);
    }
}


/* =========================================
   ROLE DASHBOARD NAVBAR BUTTON
========================================= */

const navActions = document.querySelector(".nav-actions");
let dashboardNavBtn = null;

function setupDashboardButton() {
    if (!navActions || !getToken()) return;

    const user = getLoggedInUser();
    if (!user || user.role === "admin") return;

    if (!dashboardNavBtn) {
        dashboardNavBtn = document.createElement("button");
        dashboardNavBtn.type = "button";
        dashboardNavBtn.id = "dashboard-nav-btn";
        dashboardNavBtn.className = "nav-icon-btn";
        dashboardNavBtn.textContent = "Dashboard";

        dashboardNavBtn.addEventListener("click", openRoleDashboard);
        navActions.insertBefore(dashboardNavBtn, navActions.firstChild);
    }

    dashboardNavBtn.hidden = false;
}

function removeDashboardButton() {
    if (dashboardNavBtn) {
        dashboardNavBtn.hidden = true;
    }
}


/* =========================================
   SOCKET.IO REAL-TIME CONNECTION
========================================= */

function connectSocket() {
    if (!getToken()) return;

    if (typeof io !== "function") {
        console.warn("Socket.IO client is not available.");
        return;
    }

    if (socket) {
        socket.disconnect();
        socket = null;
    }

    socket = io("http://localhost:5000", {
        auth: {
            token: getToken()
        }
    });

    socket.on("connect", function () {
        console.log("Connected to ReLive real-time server.");
    });

    socket.on("connect_error", function (error) {
        console.error("Socket connection error:", error.message);
    });

    socket.on("new_message", function (message) {
        handleIncomingMessage(message);
    });

    socket.on("new_notification", function (notification) {
        handleIncomingNotification(notification);
    });

    socket.on("new_chat", function () {
        if (document.getElementById("chat-page") &&
            !document.getElementById("chat-page").hidden) {
            loadChats();
        }
    });

    socket.on("chat_updated", function () {
        loadChats();
    });

    socket.on("messages_read", function (data) {
        if (currentChatId && data.chatId === currentChatId) {
            loadChatMessages(currentChatId, false);
        }
    });

    socket.on("notification_count_updated", function (data) {
        updateNotificationCount(data.unreadCount);
    });

    socket.on("user_status", function (data) {
        updateChatPartnerStatus(data);
    });

    socket.on("disconnect", function () {
        console.log("Disconnected from ReLive real-time server.");
    });
}/* =========================================
   HANDLE INCOMING CHAT EVENTS
========================================= */

function handleIncomingMessage(payload) {
    // The server sends { chatId, message }; a bare message object also works.
    const message =
        payload && payload.message && typeof payload.message === "object"
            ? payload.message
            : payload;

    if (!message || !currentChatId) return;

    const messageChatId = getId(message.chat) || (payload && payload.chatId) || "";

    if (String(messageChatId) === String(currentChatId)) {
        const user = getLoggedInUser();
        const senderId = getId(message.sender);
        const currentUserId = user ? getId(user) : null;

        if (String(senderId) !== String(currentUserId)) {
            // Follow new messages only if the reader is already at the bottom,
            // so scrolling up to read older messages is never interrupted.
            appendChatMessage(message, isChatNearBottom());

            const chatPageElement = document.getElementById("chat-page");

            if (chatPageElement && !chatPageElement.hidden) {
                apiRequest("/chats/" + currentChatId + "/read", {
                    method: "PATCH"
                }).catch(console.error);
            }
        }

        loadChats();
    } else {
        loadChats();
    }
}

function handleIncomingNotification(notification) {
    updateNotificationCountFromServer();

    if (notification) {
        console.log("New ReLive notification:", notification.title);
    }

    const notificationsPage = document.getElementById("notifications-page");

    if (notificationsPage && !notificationsPage.hidden) {
        loadNotifications();
    }
}

function updateChatPartnerStatus(data) {
    if (!currentChat || !data || !data.userId) return;

    const participants = currentChat.participants || [];
    const user = getLoggedInUser();

    const partner = participants.find(function (person) {
        return String(getId(person)) !== String(getId(user));
    });

    if (!partner || String(getId(partner)) !== String(data.userId)) {
        return;
    }

    const statusElement = document.getElementById("chat-partner-status");

    if (statusElement) {
        statusElement.textContent = data.isOnline
            ? "Online"
            : "Last seen " + formatDate(data.lastSeen);
    }
}


/* =========================================
   CHAT PAGE NAVIGATION
========================================= */

const chatPage = document.getElementById("chat-page");
const chatBackBtn = document.getElementById("chat-back-btn");
const chatListElement = document.getElementById("chat-list");
const chatEmptyState = document.getElementById("chat-empty-state");
const chatActivePanel = document.getElementById("chat-active-panel");
const chatPartnerName = document.getElementById("chat-partner-name");
const chatPartnerStatus = document.getElementById("chat-partner-status");
const chatMessagesElement = document.getElementById("chat-messages");
const chatMessageForm = document.getElementById("chat-message-form");
const chatMessageInput = document.getElementById("chat-message-input");

if (chatOpenBtn) {
    chatOpenBtn.addEventListener("click", openChatPage);
}

if (chatBackBtn) {
    chatBackBtn.addEventListener("click", function () {
        showPage(document.getElementById("home"));
    });
}

function openChatPage() {
    if (!requireLogin()) return;

    // Never leave a previously selected conversation on screen.
    resetChatInterface();
    showPage(chatPage);
    loadChats();
}


/* =========================================
   CREATE / OPEN ITEM CHAT
========================================= */

async function startItemChat(item) {
    if (!requireLogin()) return;

    if (!item || !item._id) {
        alert("Unable to open this conversation.");
        return;
    }

    try {
        const data = await apiRequest("/chats", {
            method: "POST",
            body: JSON.stringify({
                contextType: "item",
                relatedId: item._id
            })
        });

        closeItemDetails();
        showPage(chatPage);

        await loadChats();

        const chat = data.chat || data;
        const chatId = getId(chat);

        if (chatId) {
            await openChat(chatId);
        }

    } catch (error) {
        alert(error.message);
    }
}

async function openRelatedChat(contextType, relatedId) {
    if (!requireLogin()) return;

    if (!relatedId) {
        alert("This conversation is not available.");
        return;
    }

    try {
        const data = await apiRequest("/chats", {
            method: "POST",
            body: JSON.stringify({
                contextType,
                relatedId
            })
        });

        showPage(chatPage);
        await loadChats();

        const chat = data.chat || data;
        const chatId = getId(chat);

        if (chatId) {
            await openChat(chatId);
        }

    } catch (error) {
        alert(error.message);
    }
}


/* =========================================
   OPEN EXISTING ITEM CHAT
========================================= */

async function openExistingItemChat(itemId, sellerId) {
    if (!requireLogin()) return;

    if (!itemId) {
        alert("The item conversation could not be found.");
        return;
    }

    try {
        const data = await apiRequest("/chats");
        const chats = data.chats || [];
        const user = getLoggedInUser();
        const currentUserId = user ? String(getId(user)) : "";

        const existing = chats.find(function (chat) {
            if (chat.contextType !== "item" ||
                String(getId(chat.item)) !== String(itemId)) {
                return false;
            }

            const participants = chat.participants || [];

            const hasCurrentUser = participants.some(function (person) {
                return String(getId(person)) === currentUserId;
            });

            const hasSeller = !sellerId || participants.some(function (person) {
                return String(getId(person)) === String(sellerId);
            });

            return hasCurrentUser && hasSeller;
        });

        if (!existing) {
            alert(
                "No existing chat was found for this item. Open the seller chat from the marketplace listing before sending a purchase request."
            );
            return;
        }

        chatList = chats;
        showPage(chatPage);
        renderChatList();
        await openChat(getId(existing));

    } catch (error) {
        alert(error.message);
    }
}


/* =========================================
   LOAD CHAT LIST
========================================= */

async function loadChats() {
    if (!chatListElement) return;

    const requestedUserId = getLoggedInUser()
        ? String(getId(getLoggedInUser()))
        : "";

    if (!getToken() || !requestedUserId) {
        resetChatInterface();
        return;
    }

    chatListElement.textContent = "Loading conversations...";

    try {
        const data = await apiRequest("/chats");

        // Ignore responses that arrive after another account has logged in.
        const activeUser = getLoggedInUser();
        const activeUserId = activeUser ? String(getId(activeUser)) : "";

        if (!getToken() || activeUserId !== requestedUserId) return;

        chatList = (data.chats || []).filter(function (chat) {
            const participants = chat.participants || [];

            return participants.some(function (person) {
                return String(getId(person)) === requestedUserId;
            });
        });

        // If the selected chat is not part of this account's chat list,
        // clear it instead of leaving another user's conversation visible.
        if (currentChatId) {
            const refreshedCurrentChat = chatList.find(function (chat) {
                return String(getId(chat)) === String(currentChatId);
            });

            if (refreshedCurrentChat) {
                currentChat = refreshedCurrentChat;
                updateChatHeader();
            } else {
                resetChatInterface();
            }
        }

        renderChatList();

    } catch (error) {
        chatListElement.textContent = error.message;
        resetActiveConversation();
    }
}


/* =========================================
   RENDER CHAT LIST
========================================= */

function renderChatList() {
    if (!chatListElement) return;

    chatListElement.innerHTML = "";

    if (!chatList.length) {
        const empty = document.createElement("p");
        empty.textContent = "No conversations yet. Contact a seller to start chatting.";
        chatListElement.appendChild(empty);

        resetActiveConversation();
        return;
    }

    const user = getLoggedInUser();
    const currentUserId = user ? String(getId(user)) : "";

    chatList.forEach(function (chat) {
        const participants = chat.participants || [];

        const partner = participants.find(function (person) {
            return String(getId(person)) !== currentUserId;
        });

        const button = document.createElement("button");
        button.type = "button";
        button.className = "chat-list-item";

        if (String(getId(chat)) === String(currentChatId)) {
            button.classList.add("active");
        }

        const name = document.createElement("strong");
        name.textContent = partner ? partner.name : "ReLive User";

        const lastMessage = document.createElement("span");
        lastMessage.textContent = chat.lastMessage || "Start a conversation";

        const date = document.createElement("small");
        date.textContent = chat.lastMessageAt
            ? formatDate(chat.lastMessageAt)
            : "";

        button.append(name, lastMessage, date);

        button.addEventListener("click", function () {
            openChat(getId(chat));
        });

        chatListElement.appendChild(button);
    });
}


/* =========================================
   RESET ACTIVE CONVERSATION
========================================= */

function resetActiveConversation() {
    currentChatId = null;
    currentChat = null;

    if (chatMessagesElement) {
        chatMessagesElement.replaceChildren();
    }

    if (chatActivePanel) {
        chatActivePanel.hidden = true;
    }

    if (chatEmptyState) {
        chatEmptyState.hidden = false;
    }

    if (chatPartnerName) {
        chatPartnerName.textContent = "Select a conversation";
    }

    if (chatPartnerStatus) {
        chatPartnerStatus.textContent = "";
    }

    if (chatMessageInput) {
        chatMessageInput.value = "";
    }
}/* =========================================
   OPEN A CHAT
========================================= */

async function openChat(chatId) {
    if (!chatId || !getToken()) return;

    const user = getLoggedInUser();
    const currentUserId = user ? String(getId(user)) : "";

    // Only open chats that belong to the logged-in user.
    const selectedChat = chatList.find(function (chat) {
        return String(getId(chat)) === String(chatId);
    });

    if (!selectedChat) {
        resetActiveConversation();
        alert("You are not a participant in this conversation.");
        return;
    }

    const participants = selectedChat.participants || [];
    const isParticipant = participants.some(function (person) {
        return String(getId(person)) === currentUserId;
    });

    if (!isParticipant) {
        resetActiveConversation();
        alert("You are not authorized to view this conversation.");
        return;
    }

    currentChatId = String(chatId);
    currentChat = selectedChat;

    if (chatEmptyState) chatEmptyState.hidden = true;
    if (chatActivePanel) chatActivePanel.hidden = false;

    updateChatHeader();
    renderChatList();

    await loadChatMessages(chatId, true);

    // Ensure the selected chat did not change during the request.
    if (String(currentChatId) !== String(chatId)) return;

    try {
        await apiRequest("/chats/" + chatId + "/read", {
            method: "PATCH"
        });
    } catch (error) {
        console.error("Unable to mark messages as read:", error);
    }
}


/* =========================================
   UPDATE CHAT HEADER
========================================= */

function updateChatHeader() {
    if (!currentChat) return;

    const user = getLoggedInUser();
    const currentUserId = user ? String(getId(user)) : "";

    const participants = currentChat.participants || [];

    // Find the participant whose ID is different from the logged-in user.
    const partner = participants.find(function (person) {
        return String(getId(person)) !== currentUserId;
    });

    if (!partner) {
        resetActiveConversation();
        return;
    }

    if (chatPartnerName) {
        chatPartnerName.textContent = partner.name || "ReLive User";
    }

    if (chatPartnerStatus) {
        chatPartnerStatus.textContent = partner.isOnline
            ? "Online"
            : partner.lastSeen
                ? "Last seen " + formatDate(partner.lastSeen)
                : "Offline";
    }
}


/* =========================================
   LOAD CHAT MESSAGES
========================================= */

async function loadChatMessages(chatId, clearFirst = true) {
    if (!chatMessagesElement || !getToken()) return;

    const user = getLoggedInUser();
    const requestedUserId = user ? String(getId(user)) : "";

    if (!requestedUserId || String(currentChatId) !== String(chatId)) return;

    if (clearFirst) {
        chatMessagesElement.innerHTML = "<p>Loading messages...</p>";
    }

    try {
        const data = await apiRequest("/chats/" + chatId + "/messages");

        // Ignore stale responses from a previous account or chat.
        const activeUser = getLoggedInUser();
        const activeUserId = activeUser ? String(getId(activeUser)) : "";

        if (!getToken() ||
            activeUserId !== requestedUserId ||
            String(currentChatId) !== String(chatId)) {
            return;
        }

        const messages = data.messages || [];

        chatMessagesElement.innerHTML = "";

        if (!messages.length) {
            const empty = document.createElement("p");
            empty.className = "chat-no-messages";
            empty.textContent = "No messages yet. Say hello!";
            chatMessagesElement.appendChild(empty);
            return;
        }

        messages.forEach(function (message) {
            appendChatMessage(message, false);
        });

        chatMessagesElement.scrollTop = chatMessagesElement.scrollHeight;

    } catch (error) {
        if (String(currentChatId) === String(chatId)) {
            chatMessagesElement.textContent = error.message;
        }
    }
}


/* =========================================
   DISPLAY CHAT MESSAGE
========================================= */

function appendChatMessage(message, scroll = true) {
    if (!chatMessagesElement || !message || typeof message !== "object" ||
        !message.text || !getToken()) return;

    const user = getLoggedInUser();
    const currentUserId = user ? String(getId(user)) : "";
    const senderId = String(getId(message.sender));

    const ownMessage = senderId === currentUserId;

    const wrapper = document.createElement("div");
    wrapper.className = ownMessage
        ? "chat-message sent"
        : "chat-message received";

    const text = document.createElement("p");
    text.textContent = message.text || "";

    const date = document.createElement("small");
    date.textContent = formatDate(message.createdAt);

    wrapper.append(text, date);
    chatMessagesElement.appendChild(wrapper);

    if (scroll) {
        scrollChatToBottom(true);
    }
}

// True when the messages box is scrolled to (or very near) the newest message.
function isChatNearBottom() {
    if (!chatMessagesElement) return true;

    return chatMessagesElement.scrollHeight -
        chatMessagesElement.scrollTop -
        chatMessagesElement.clientHeight < 120;
}

// Scrolls the messages box (not the whole page) down to the newest message.
function scrollChatToBottom(smooth) {
    if (!chatMessagesElement) return;

    const top = chatMessagesElement.scrollHeight;

    const distance = top -
        chatMessagesElement.scrollTop -
        chatMessagesElement.clientHeight;

    // Short hops animate smoothly; long jumps (e.g. after reading old
    // messages) go straight to the bottom instead of crawling there.
    if (smooth && distance < 600 &&
        typeof chatMessagesElement.scrollTo === "function") {
        chatMessagesElement.scrollTo({ top: top, behavior: "smooth" });
    } else {
        chatMessagesElement.scrollTop = top;
    }
}


/* =========================================
   SEND CHAT MESSAGE
========================================= */

if (chatMessageForm) {
    chatMessageForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        if (!requireLogin()) return;

        if (!currentChatId) {
            alert("Please select a conversation first.");
            return;
        }

        const text = chatMessageInput.value.trim();
        if (!text) return;

        const sendingChatId = String(currentChatId);
        const sendingUser = getLoggedInUser();
        const sendingUserId = sendingUser
            ? String(getId(sendingUser))
            : "";

        const submitButton = chatMessageForm.querySelector('button[type="submit"]');
        if (submitButton) submitButton.disabled = true;

        try {
            const data = await apiRequest(
                "/chats/" + sendingChatId + "/messages",
                {
                    method: "POST",
                    body: JSON.stringify({ text })
                }
            );

            // Do not display a message in a different account's chat.
            const activeUser = getLoggedInUser();
            const activeUserId = activeUser
                ? String(getId(activeUser))
                : "";

            if (activeUserId !== sendingUserId ||
                String(currentChatId) !== sendingChatId) {
                return;
            }

            chatMessageInput.value = "";

            // The server may reply with the saved message object, or with just a
            // text note in data.message. Only draw it directly if it is a real
            // message object; otherwise reload the conversation from the server.
            const savedMessage = [data.chatMessage, data.newMessage, data.data, data.message]
                .find(function (candidate) {
                    return candidate && typeof candidate === "object" && candidate.text;
                });

            if (savedMessage) {
                appendChatMessage(Object.assign(
                    { sender: sendingUserId, createdAt: new Date().toISOString() },
                    savedMessage
                ));
            } else {
                await loadChatMessages(sendingChatId);
            }

            loadChats();

        } catch (error) {
            alert(error.message);
        } finally {
            if (submitButton) submitButton.disabled = false;
            if (chatMessageInput) chatMessageInput.focus();
        }
    });
}


/* =========================================
   NOTIFICATIONS PAGE
========================================= */

const notificationsPage = document.getElementById("notifications-page");
const notificationsList = document.getElementById("notifications-list");
const notificationsBackBtn = document.getElementById("notifications-back-btn");
const markAllNotificationsReadBtn =
    document.getElementById("mark-all-notifications-read");
const notificationCount = document.getElementById("notification-count");

if (notificationsOpenBtn) {
    notificationsOpenBtn.addEventListener("click", openNotificationsPage);
}

if (notificationsBackBtn) {
    notificationsBackBtn.addEventListener("click", function () {
        showPage(document.getElementById("home"));
    });
}

function openNotificationsPage() {
    if (!requireLogin()) return;

    showPage(notificationsPage);
    loadNotifications();
}/* =========================================
   NOTIFICATION COUNT
========================================= */

function updateNotificationCount(count) {
    if (!notificationCount) return;

    const value = Math.max(0, Number(count) || 0);

    notificationCount.textContent = value > 99 ? "99+" : String(value);
    notificationCount.hidden = value === 0;
}

async function updateNotificationCountFromServer() {
    try {
        const data = await apiRequest("/notifications/unread-count");
        updateNotificationCount(data.unreadCount);
    } catch (error) {
        console.error("Notification count error:", error);
    }
}

async function loadNotificationCount() {
    await updateNotificationCountFromServer();
}


/* =========================================
   LOAD NOTIFICATIONS
========================================= */

async function loadNotifications() {
    if (!notificationsList) return;

    notificationsList.textContent = "Loading notifications...";

    try {
        const data = await apiRequest("/notifications");

        const notifications = data.notifications || [];

        if (data.unreadCount !== undefined) {
            updateNotificationCount(data.unreadCount);
        }

        renderNotifications(notifications);

    } catch (error) {
        notificationsList.textContent = error.message;
    }
}


/* =========================================
   DISPLAY NOTIFICATIONS
========================================= */

function renderNotifications(notifications) {
    if (!notificationsList) return;

    notificationsList.innerHTML = "";

    if (!notifications.length) {
        const empty = document.createElement("p");
        empty.className = "activity-empty";
        empty.textContent = "You don't have any notifications yet.";
        notificationsList.appendChild(empty);
        return;
    }

    notifications.forEach(function (notification) {
        const card = document.createElement("article");
        card.className = "notification-card";

        if (!notification.isRead) {
            card.classList.add("unread");
        }

        const title = document.createElement("h3");
        title.textContent = notification.title || "ReLive Update";

        const message = document.createElement("p");
        message.textContent = notification.message || "";

        const date = document.createElement("small");
        date.textContent = formatDate(notification.createdAt);

        card.append(title, message, date);

        const actions = document.createElement("div");
        actions.className = "notification-actions";

        if (!notification.isRead) {
            const readButton = document.createElement("button");
            readButton.type = "button";
            readButton.className = "activity-status-btn";
            readButton.textContent = "Mark as Read";

            readButton.addEventListener("click", function () {
                markNotificationRead(notification._id);
            });

            actions.appendChild(readButton);
        }

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "activity-status-btn";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", function () {
            deleteNotification(notification._id);
        });

        actions.appendChild(deleteButton);
        card.appendChild(actions);

        notificationsList.appendChild(card);
    });
}


/* =========================================
   MARK NOTIFICATION AS READ
========================================= */

async function markNotificationRead(notificationId) {
    try {
        await apiRequest("/notifications/" + notificationId + "/read", {
            method: "PATCH"
        });

        loadNotifications();
        updateNotificationCountFromServer();

    } catch (error) {
        alert(error.message);
    }
}


/* =========================================
   MARK ALL NOTIFICATIONS AS READ
========================================= */

if (markAllNotificationsReadBtn) {
    markAllNotificationsReadBtn.addEventListener("click", async function () {
        try {
            await apiRequest("/notifications/read-all", {
                method: "PATCH"
            });

            updateNotificationCount(0);
            loadNotifications();

        } catch (error) {
            alert(error.message);
        }
    });
}


/* =========================================
   DELETE NOTIFICATION
========================================= */

async function deleteNotification(notificationId) {
    if (!confirm("Delete this notification?")) return;

    try {
        const data = await apiRequest("/notifications/" + notificationId, {
            method: "DELETE"
        });

        if (data.unreadCount !== undefined) {
            updateNotificationCount(data.unreadCount);
        }

        loadNotifications();

    } catch (error) {
        alert(error.message);
    }
}


/* =========================================
   MARKETPLACE INITIALIZATION
========================================= */

function initializeMarketplace() {
    if (itemsContainer) {
        loadItems();
    }
}


/* =========================================
   APPLICATION INITIALIZATION
========================================= */

function initializeReLive() {
    showLoginForm();
    updateNavbar();

    // Do not restore a previously selected chat from another session.
    resetChatInterface();

    if (getToken()) {
        connectSocket();
        setupDashboardButton();
        loadNotificationCount();
    }

    showPage(document.getElementById("home"));
    initializeMarketplace();
}
/* HERO HOW IT WORKS BUTTON */

const heroHowItWorksLink = document.querySelector(
    '.hero-buttons a[href="#how-it-works"]'
);

if (heroHowItWorksLink) {
    heroHowItWorksLink.addEventListener("click", function (event) {
        event.preventDefault();
        showPage(document.getElementById("how-it-works"));
    });
}
initializeReLive();

/* =========================================
   MOBILE MENU (hamburger)
========================================= */

const siteHeader = document.querySelector(".navbar");
const navToggleBtn = document.getElementById("nav-toggle");
const navMenu = document.getElementById("nav-menu");

function setNavOpen(open) {
    if (!siteHeader || !navToggleBtn) return;

    siteHeader.classList.toggle("nav-open", open);
    navToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
    navToggleBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}

if (siteHeader && navToggleBtn && navMenu) {
    navToggleBtn.addEventListener("click", function () {
        setNavOpen(!siteHeader.classList.contains("nav-open"));
    });

    // Choosing anything in the menu closes it.
    navMenu.addEventListener("click", function (event) {
        if (event.target.closest("a, button")) {
            setNavOpen(false);
        }
    });

    // Tapping outside the header closes it.
    document.addEventListener("click", function (event) {
        if (!siteHeader.contains(event.target)) {
            setNavOpen(false);
        }
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") setNavOpen(false);
    });

    // Rotating to landscape / resizing to desktop resets the menu.
    window.addEventListener("resize", function () {
        if (window.innerWidth > 950) setNavOpen(false);
    });
}


/* =========================================
   BUTTON CLICK RIPPLE (animation)
========================================= */

document.addEventListener("click", function (event) {
    if (!event.target || typeof event.target.closest !== "function") return;

    const button = event.target.closest(".primary-btn, .secondary-btn, .ai-button");
    if (!button || button.disabled) return;

    const rect = button.getBoundingClientRect();
    const dot = document.createElement("span");

    dot.className = "ripple-dot";
    dot.style.left = (event.clientX - rect.left) + "px";
    dot.style.top = (event.clientY - rect.top) + "px";

    button.appendChild(dot);

    setTimeout(function () {
        dot.remove();
    }, 650);
});
