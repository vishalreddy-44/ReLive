/* =========================================
   PAGE NAVIGATION
========================================= */

const pageSections = [
    document.getElementById("home"),
    document.getElementById("how-it-works"),
    document.getElementById("explore"),
    document.getElementById("marketplace-page"),
    document.getElementById("about"),
    document.querySelector(".ai-section"),
    document.getElementById("relive-flow"),
    document.getElementById("reuse-section"),
    document.getElementById("repair-section"),
    document.getElementById("scrap-section"),
    document.getElementById("auth-page"),
    document.getElementById("my-activity-page")
];

function showPage(section) {
    pageSections.forEach(function (page) {
        if (page) {
            page.style.display = "none";
        }
    });

    if (section) {
        section.style.display = "block";
    }

    window.scrollTo({
        top: 0,
        behavior: "instant"
    });
}


/* =========================================
   API AND AUTHENTICATION HELPERS
========================================= */

const API_URL = "http://localhost:5000/api";

function getToken() {
    return localStorage.getItem("reliveToken");
}

function getAuthHeaders() {
    const headers = {
        "Content-Type": "application/json"
    };

    const token = getToken();

    if (token) {
        headers.Authorization = "Bearer " + token;
    }

    return headers;
}

function getLoggedInUser() {
    const user = localStorage.getItem("reliveUser");

    return user ? JSON.parse(user) : null;
}

function updateNavbar() {
    const loginBtn = document.getElementById("login-btn");
    const activityLink = document.getElementById("my-activity-link");

    if (!loginBtn) {
        return;
    }

    if (getToken()) {
        loginBtn.textContent = "Logout";

        if (activityLink) {
            activityLink.style.display = "inline";
        }
    } else {
        loginBtn.textContent = "Login";

        if (activityLink) {
            activityLink.style.display = "none";
        }
    }
}


/* =========================================
   NAVBAR
========================================= */

const homeLink =
    document.querySelector('.nav-links a[href="#home"]');

const howItWorksLink =
    document.querySelector('.nav-links a[href="#how-it-works"]');

const exploreLink =
    document.querySelector('.nav-links a[href="#explore"]');

const aboutLink =
    document.querySelector('.nav-links a[href="#about"]');

const loginBtn =
    document.getElementById("login-btn");

if (homeLink) {
    homeLink.addEventListener("click", function (event) {
        event.preventDefault();

        document.body.classList.remove("flow-open");

        showPage(document.getElementById("home"));
    });
}

if (howItWorksLink) {
    howItWorksLink.addEventListener("click", function (event) {
        event.preventDefault();

        document.body.classList.remove("flow-open");

        showPage(document.getElementById("how-it-works"));
    });
}

if (exploreLink) {
    exploreLink.addEventListener("click", function (event) {
        event.preventDefault();

        document.body.classList.remove("flow-open");

        showPage(document.getElementById("explore"));
    });
}

if (aboutLink) {
    aboutLink.addEventListener("click", function (event) {
        event.preventDefault();

        document.body.classList.remove("flow-open");

        showPage(document.getElementById("about"));
    });
}


/* =========================================
   AUTHENTICATION PAGE
========================================= */

const authPage = document.getElementById("auth-page");

const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");

const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const authMessage = document.getElementById("auth-message");

const showRegisterBtn =
    document.getElementById("show-register-btn");

const showLoginBtn =
    document.getElementById("show-login-btn");


function showLoginForm() {
    if (!loginForm || !registerForm) {
        return;
    }

    loginForm.style.display = "block";
    registerForm.style.display = "none";

    if (authTitle) {
        authTitle.textContent = "Welcome Back";
    }

    if (authSubtitle) {
        authSubtitle.textContent = "Login to your ReLive account.";
    }

    if (authMessage) {
        authMessage.textContent = "";
        authMessage.style.color = "";
    }
}


function showRegisterForm() {
    if (!loginForm || !registerForm) {
        return;
    }

    loginForm.style.display = "none";
    registerForm.style.display = "block";

    if (authTitle) {
        authTitle.textContent = "Create Account";
    }

    if (authSubtitle) {
        authSubtitle.textContent = "Join ReLive and give your things a new life.";
    }

    if (authMessage) {
        authMessage.textContent = "";
        authMessage.style.color = "";
    }
}


if (loginBtn) {
    loginBtn.addEventListener("click", function (event) {
        event.preventDefault();

        if (getToken()) {
            localStorage.removeItem("reliveToken");
            localStorage.removeItem("reliveUser");

            updateNavbar();

            alert("You have logged out successfully!");

            showPage(document.getElementById("home"));
        } else {
            showLoginForm();
            showPage(authPage);
        }
    });
}


if (showRegisterBtn) {
    showRegisterBtn.addEventListener("click", showRegisterForm);
}

if (showLoginBtn) {
    showLoginBtn.addEventListener("click", showLoginForm);
}


/* =========================================
   USER REGISTRATION
========================================= */

if (registerForm) {
    registerForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const name =
            document.getElementById("register-name").value.trim();

        const email =
            document.getElementById("register-email").value.trim();

        const password =
            document.getElementById("register-password").value;

        const role =
            document.getElementById("register-role").value;

        if (!name || !email || !password || !role) {
            authMessage.textContent = "Please fill in all fields.";
            authMessage.style.color = "red";
            return;
        }

        if (password.length < 6) {
            authMessage.textContent =
                "Password must contain at least 6 characters.";

            authMessage.style.color = "red";
            return;
        }

        try {
            const response = await fetch(
                API_URL + "/auth/register",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        name: name,
                        email: email,
                        password: password,
                        role: role
                    })
                }
            );

            const data = await response.json();

            if (response.ok) {
                authMessage.textContent =
                    "Registration successful! Please login.";

                authMessage.style.color = "green";

                registerForm.reset();

                showLoginForm();
            } else {
                authMessage.textContent =
                    data.message || "Registration failed.";

                authMessage.style.color = "red";
            }

        } catch (error) {
            console.error("Registration error:", error);

            authMessage.textContent =
                "Could not connect to the ReLive server.";

            authMessage.style.color = "red";
        }
    });
}


/* =========================================
   USER LOGIN
========================================= */

if (loginForm) {
    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const email =
            document.getElementById("login-email").value.trim();

        const password =
            document.getElementById("login-password").value;

        if (!email || !password) {
            authMessage.textContent =
                "Please enter your email and password.";

            authMessage.style.color = "red";
            return;
        }

        try {
            const response = await fetch(
                API_URL + "/auth/login",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        email: email,
                        password: password
                    })
                }
            );

            const data = await response.json();

            if (response.ok) {
                localStorage.setItem("reliveToken", data.token);

                localStorage.setItem(
                    "reliveUser",
                    JSON.stringify(data.user)
                );

                updateNavbar();

                loginForm.reset();

                alert("Login successful! Welcome to ReLive.");

                showPage(document.getElementById("home"));

            } else {
                authMessage.textContent =
                    data.message || "Invalid email or password.";

                authMessage.style.color = "red";
            }

        } catch (error) {
            console.error("Login error:", error);

            authMessage.textContent =
                "Could not connect to the ReLive server.";

            authMessage.style.color = "red";
        }
    });
}


/* =========================================
   GET STARTED
========================================= */

const getStartedBtns =
    document.querySelectorAll(".get-started-btn");

const reliveFlow =
    document.getElementById("relive-flow");

const flowBackBtn =
    document.getElementById("flow-back-btn");

getStartedBtns.forEach(function (button) {
    button.addEventListener("click", function (event) {
        event.preventDefault();

        showPage(reliveFlow);

        document.body.classList.add("flow-open");
    });
});


/* =========================================
   BACK FROM GET STARTED
========================================= */

if (flowBackBtn) {
    flowBackBtn.addEventListener("click", function () {
        document.body.classList.remove("flow-open");

        showPage(document.getElementById("home"));
    });
}


/* =========================================
   PATH SELECTION
========================================= */

const pathBtns =
    document.querySelectorAll(".path-btn");

pathBtns.forEach(function (button) {
    button.addEventListener("click", function () {
        let selectedSection = null;        if (button.classList.contains("reuse-btn")) {
            selectedSection =
                document.getElementById("reuse-section");
        }

        if (button.classList.contains("repair-btn")) {
            selectedSection =
                document.getElementById("repair-section");
        }

        if (button.classList.contains("scrap-btn")) {
            selectedSection =
                document.getElementById("scrap-section");
        }

        if (selectedSection) {
            showPage(selectedSection);
        }
    });
});


/* =========================================
   BACK FROM PATH FORMS
========================================= */

const pathBackBtns =
    document.querySelectorAll(".path-section .path-back-btn");

pathBackBtns.forEach(function (button) {
    button.addEventListener("click", function () {
        showPage(reliveFlow);
    });
});


/* =========================================
   REUSE / SELL
========================================= */

const reuseSubmitBtn =
    document.getElementById("reuse-submit-btn");

if (reuseSubmitBtn) {
    reuseSubmitBtn.addEventListener("click", async function () {
        const itemName =
            document.getElementById("reuse-item-name").value.trim();

        const category =
            document.getElementById("reuse-category").value;

        const description =
            document.getElementById("reuse-description").value.trim();

        const price =
            document.getElementById("reuse-price").value;

        const location =
            document.getElementById("reuse-location").value.trim();

        if (
            itemName === "" ||
            category === "" ||
            description === "" ||
            price === "" ||
            location === ""
        ) {
            alert("Please fill in all the fields.");
            return;
        }

        if (Number(price) < 0) {
            alert("Price cannot be negative.");
            return;
        }

        try {
            const response = await fetch(
                API_URL + "/items",
                {
                    method: "POST",
                    headers: getAuthHeaders(),
                    body: JSON.stringify({
                        name: itemName,
                        category: category,
                        description: description,
                        price: Number(price),
                        location: location
                    })
                }
            );

            const data = await response.json();

            if (response.ok) {
                alert("Item listed successfully!");

                document.getElementById("reuse-item-name").value = "";
                document.getElementById("reuse-category").value = "";
                document.getElementById("reuse-description").value = "";
                document.getElementById("reuse-price").value = "";
                document.getElementById("reuse-location").value = "";

            } else {
                alert(
                    "Failed to list item: " +
                    (data.message || "Please try again.")
                );
            }

        } catch (error) {
            console.error("Error:", error);

            alert("Could not connect to the ReLive server.");
        }
    });
}


/* =========================================
   REPAIR & SELL
========================================= */

const repairSubmitBtn =
    document.getElementById("repair-submit-btn");

if (repairSubmitBtn) {
    repairSubmitBtn.addEventListener("click", async function () {
        const itemName =
            document.getElementById("repair-item-name").value.trim();

        const category =
            document.getElementById("repair-category").value;

        const description =
            document.getElementById("repair-description").value.trim();

        const location =
            document.getElementById("repair-location").value.trim();

        if (
            itemName === "" ||
            category === "" ||
            description === "" ||
            location === ""
        ) {
            alert("Please fill in all the fields.");
            return;
        }

        try {
            const response = await fetch(
                API_URL + "/repairs",
                {
                    method: "POST",
                    headers: getAuthHeaders(),
                    body: JSON.stringify({
                        itemName: itemName,
                        category: category,
                        description: description,
                        location: location
                    })
                }
            );

            const data = await response.json();

            if (response.ok) {
                alert("Repair request submitted successfully!");

                document.getElementById("repair-item-name").value = "";
                document.getElementById("repair-category").value = "";
                document.getElementById("repair-description").value = "";
                document.getElementById("repair-location").value = "";

            } else {
                alert(
                    "Failed to submit repair request: " +
                    (data.message || "Please try again.")
                );
            }

        } catch (error) {
            console.error("Error:", error);

            alert("Could not connect to the ReLive server.");
        }
    });
}


/* =========================================
   SCRAP
========================================= */

const scrapSubmitBtn =
    document.getElementById("scrap-submit-btn");

if (scrapSubmitBtn) {
    scrapSubmitBtn.addEventListener("click", async function () {
        const category =
            document.getElementById("scrap-category").value;

        const quantity =
            document.getElementById("scrap-quantity").value;

        const unit =
            document.getElementById("scrap-unit").value;

        const location =
            document.getElementById("scrap-location").value.trim();

        if (
            category === "" ||
            quantity === "" ||
            location === ""
        ) {
            alert("Please fill in all the fields.");
            return;
        }

        if (Number(quantity) <= 0) {
            alert("Quantity must be greater than zero.");
            return;
        }

        try {
            const response = await fetch(
                API_URL + "/scrap",
                {
                    method: "POST",
                    headers: getAuthHeaders(),
                    body: JSON.stringify({
                        category: category,
                        quantity: Number(quantity),
                        unit: unit,
                        location: location
                    })
                }
            );

            const data = await response.json();

            if (response.ok) {
                alert("Scrap pickup request submitted successfully!");

                document.getElementById("scrap-category").value = "";
                document.getElementById("scrap-quantity").value = "";
                document.getElementById("scrap-unit").value = "kg";
                document.getElementById("scrap-location").value = "";

            } else {
                alert(
                    "Failed to submit scrap request: " +
                    (data.message || "Please try again.")
                );
            }

        } catch (error) {
            console.error("Error:", error);

            alert("Could not connect to the ReLive server.");
        }
    });
}


/* =========================================
   MARKETPLACE ELEMENTS
========================================= */

const itemsContainer =
    document.getElementById("items-container");

const searchInput =
    document.getElementById("search-input");

const categoryFilter =
    document.getElementById("category-filter");

const sortFilter =
    document.getElementById("sort-filter");

const itemModal =
    document.getElementById("item-modal");

const closeModalBtn =
    document.getElementById("close-modal");

const modalItemDetails =
    document.getElementById("modal-item-details");

let allItems = [];


/* =========================================
   CATEGORY ICONS
========================================= */

const categoryIcons = {
    books: "📚",
    furniture: "🪑",
    electronics: "📱",
    bicycles: "🚲",
    bicycle: "🚲",
    other: "📦"
};


/* =========================================
   FETCH ITEMS FROM MONGODB
========================================= */

async function loadItems() {
    if (!itemsContainer) {
        return;
    }

    itemsContainer.textContent = "Loading items...";

    try {
        const response = await fetch(API_URL + "/items");

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Unable to fetch items");
        }

        allItems = Array.isArray(data.items) ? data.items : [];

        renderItems();

    } catch (error) {
        console.error("Error loading items:", error);

        itemsContainer.textContent =
            "Unable to load items. Please try again.";
    }
}


/* =========================================
   SEARCH, FILTER AND SORT
========================================= */

function getFilteredItems() {
    let filteredItems = [...allItems];

    const searchText =
        searchInput
            ? searchInput.value.trim().toLowerCase()
            : "";

    if (searchText !== "") {
        filteredItems = filteredItems.filter(function (item) {
            return (item.name || "").toLowerCase().includes(searchText);
        });
    }

    const selectedCategory =
        categoryFilter ? categoryFilter.value : "all";

    if (selectedCategory !== "all") {
        filteredItems = filteredItems.filter(function (item) {
            return (item.category || "").toLowerCase() === selectedCategory;
        });
    }

    const selectedSort =
        sortFilter ? sortFilter.value : "newest";

    if (selectedSort === "low-high") {
        filteredItems.sort(function (a, b) {
            return Number(a.price) - Number(b.price);
        });

    } else if (selectedSort === "high-low") {
        filteredItems.sort(function (a, b) {
            return Number(b.price) - Number(a.price);
        });

    } else {
        filteredItems.sort(function (a, b) {
            return new Date(b.createdAt) - new Date(a.createdAt);
        });
    }

    return filteredItems;
}


/* =========================================
   DISPLAY MARKETPLACE ITEMS
========================================= */

function renderItems() {
    if (!itemsContainer) {
        return;
    }

    const filteredItems = getFilteredItems();

    itemsContainer.innerHTML = "";

    if (filteredItems.length === 0) {
        const emptyMessage = document.createElement("p");

        emptyMessage.className = "marketplace-empty";

        emptyMessage.textContent =
            allItems.length === 0
                ? "No items listed yet. Be the first to list an item!"
                : "No items match your search or filters.";

        itemsContainer.appendChild(emptyMessage);

        return;
    }

    filteredItems.forEach(function (item) {
        const itemCard = document.createElement("article");

        itemCard.className = "marketplace-card";

        const itemIcon = document.createElement("div");

        itemIcon.className = "marketplace-item-icon";

        itemIcon.textContent =
            categoryIcons[(item.category || "").toLowerCase()] || "📦";

        const itemDetails = document.createElement("div");

        itemDetails.className = "marketplace-item-details";

        const name = document.createElement("h3");

        name.textContent = item.name;

        const category = document.createElement("span");

        category.className = "item-category";

        category.textContent = item.category;

        const description = document.createElement("p");

        description.textContent = item.description;        const price = document.createElement("strong");

        price.textContent =
            "₹" + Number(item.price).toLocaleString("en-IN");

        const location = document.createElement("small");

        location.textContent = "📍 " + item.location;

        const itemStatus = document.createElement("span");
        itemStatus.className = "activity-status-badge";
        itemStatus.textContent = item.status || "Available";
        itemStatus.dataset.status = (item.status || "Available")
            .toLowerCase().replace(/\\s+/g, "-");

        const detailsButton = document.createElement("button");

        detailsButton.className = "view-details-btn";

        detailsButton.type = "button";

        detailsButton.textContent = "View Details";

        detailsButton.addEventListener("click", function () {
            openItemDetails(item);
        });

        itemDetails.append(
            name,
            category,
            description,
            price,
            location,
            itemStatus,
            detailsButton
        );

        itemCard.append(
            itemIcon,
            itemDetails
        );

        itemsContainer.appendChild(itemCard);
    });
}


/* =========================================
   ITEM DETAILS POPUP
========================================= */

function openItemDetails(item) {
    if (!itemModal || !modalItemDetails) {
        return;
    }

    modalItemDetails.innerHTML = "";

    const icon = document.createElement("div");

    icon.className = "modal-item-icon";

    icon.textContent =
        categoryIcons[(item.category || "").toLowerCase()] || "📦";

    const name = document.createElement("h2");

    name.id = "modal-item-title";

    name.textContent = item.name;

    const category = document.createElement("span");

    category.className = "item-category";

    category.textContent = item.category;

    const description = document.createElement("p");

    description.textContent = item.description;

    const price = document.createElement("strong");

    price.textContent =
        "₹" + Number(item.price).toLocaleString("en-IN");

    const location = document.createElement("small");

    location.textContent = "📍 " + item.location;

    const status = document.createElement("p");
    status.className = "item-detail-status";
    status.textContent = "Status: " + (item.status || "Available");

    modalItemDetails.append(
        icon,
        name,
        category,
        description,
        price,
        location,
        status
    );

    const currentUser = getLoggedInUser();
    const itemOwnerId = item.user && typeof item.user === "object"
        ? item.user._id
        : item.user;
    const currentUserId = currentUser ? currentUser._id : null;
    const isOwner = currentUserId && itemOwnerId &&
        String(currentUserId) === String(itemOwnerId);

    if (!isOwner) {
        const requestButton = document.createElement("button");
        requestButton.type = "button";
        requestButton.className = "primary-btn purchase-request-btn";
        requestButton.textContent = item.status && item.status !== "Available"
            ? "Item " + item.status
            : "Contact Seller / Request to Buy";
        requestButton.disabled = Boolean(item.status && item.status !== "Available");
        requestButton.addEventListener("click", function () {
            sendPurchaseRequest(item);
        });
        modalItemDetails.appendChild(requestButton);
    } else {
        const ownerNote = document.createElement("p");
        ownerNote.textContent = "This is your listing.";
        modalItemDetails.appendChild(ownerNote);
    }

    itemModal.classList.add("active");

    itemModal.setAttribute("aria-hidden", "false");
}


/* SEND PURCHASE REQUEST */

async function sendPurchaseRequest(item) {
    if (!getToken()) {
        closeItemDetails();
        alert("Please login first to contact the seller.");
        showLoginForm();
        showPage(authPage);
        return;
    }

    const message = prompt(
        "Add a message for the seller (optional):",
        "Hi, I am interested in buying this item."
    );

    if (message === null) {
        return;
    }

    try {
        const response = await fetch(API_URL + "/purchase-requests", {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({
                itemId: item._id,
                message: message.trim()
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Unable to send purchase request.");
        }

        alert(data.message || "Purchase request sent successfully.");
        closeItemDetails();
        loadItems();
    } catch (error) {
        console.error("Purchase request error:", error);
        alert(error.message || "Unable to send purchase request.");
    }
}


function closeItemDetails() {
    if (!itemModal) {
        return;
    }

    itemModal.classList.remove("active");

    itemModal.setAttribute("aria-hidden", "true");
}


if (closeModalBtn) {
    closeModalBtn.addEventListener("click", closeItemDetails);
}

if (itemModal) {
    itemModal.addEventListener("click", function (event) {
        if (event.target === itemModal) {
            closeItemDetails();
        }
    });
}

document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
        closeItemDetails();
    }
});


/* =========================================
   SEARCH AND FILTER EVENTS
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


/* =========================================
   MARKETPLACE PAGE NAVIGATION
========================================= */

const browseAllItemsBtn =
    document.getElementById("browse-all-items-btn");

if (browseAllItemsBtn) {
    browseAllItemsBtn.addEventListener("click", function () {
        if (categoryFilter) categoryFilter.value = "all";

        if (searchInput) searchInput.value = "";

        if (sortFilter) sortFilter.value = "newest";

        showPage(document.getElementById("marketplace-page"));

        loadItems();
    });
}


const backToExploreBtn =
    document.getElementById("back-to-explore-btn");

if (backToExploreBtn) {
    backToExploreBtn.addEventListener("click", function () {
        showPage(document.getElementById("explore"));
    });
}


/* =========================================
   CATEGORY CARD SHORTCUTS
========================================= */

const categoryCards =
    document.querySelectorAll(".category-card");

categoryCards.forEach(function (card) {
    card.addEventListener("click", function (event) {
        event.preventDefault();

        const heading = card.querySelector("h3");

        if (heading && categoryFilter) {
            const selectedCategory =
                heading.textContent.trim().toLowerCase();

            categoryFilter.value = selectedCategory;

            if (searchInput) searchInput.value = "";

            showPage(document.getElementById("marketplace-page"));

            loadItems();
        }
    });
});


/* =========================================
   MY ACTIVITY
========================================= */

const myActivityLink =
    document.getElementById("my-activity-link");

const activityBackBtn =
    document.getElementById("activity-back-btn");

const activityContent =
    document.getElementById("activity-content");

const activityTabs =
    document.querySelectorAll(".activity-tab");

const activityTabsContainer =
    document.querySelector(".activity-tabs");

let purchaseTab = document.querySelector('.activity-tab[data-type="purchases"]');

if (activityTabsContainer && !purchaseTab) {
    purchaseTab = document.createElement("button");
    purchaseTab.type = "button";
    purchaseTab.className = "activity-tab";
    purchaseTab.dataset.type = "purchases";
    purchaseTab.textContent = "Purchase Requests";
    activityTabsContainer.appendChild(purchaseTab);
}


/* OPEN MY ACTIVITY */

if (myActivityLink) {
    myActivityLink.addEventListener("click", function (event) {
        event.preventDefault();

        if (!getToken()) {
            alert("Please login first.");
            showLoginForm();
            showPage(authPage);
            return;
        }

        showPage(document.getElementById("my-activity-page"));
        loadMyActivity("items");
    });
}


/* BACK TO HOME */

if (activityBackBtn) {
    activityBackBtn.addEventListener("click", function () {
        showPage(document.getElementById("home"));
    });
}


/* TAB SWITCHING */

function activateActivityTab(selectedTab) {
    document.querySelectorAll(".activity-tab").forEach(function (button) {
        button.classList.remove("active");
    });

    selectedTab.classList.add("active");
    loadMyActivity(selectedTab.dataset.type);
}

activityTabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
        activateActivityTab(tab);
    });
});

if (purchaseTab) {
    purchaseTab.addEventListener("click", function () {
        activateActivityTab(purchaseTab);
    });
}


/* FETCH USER ACTIVITY */

async function loadMyActivity(type) {
    if (!activityContent) {
        return;
    }

    if (!getToken()) {
        activityContent.textContent = "Please login to view your activity.";
        return;
    }

    const endpoints = {
        items: "/items/my",
        repairs: "/repairs/my",
        scrap: "/scrap/my",
        purchases: "/purchase-requests/my"
    };

    activityContent.textContent = "Loading your activity...";

    try {
        const response = await fetch(API_URL + endpoints[type], {
            method: "GET",
            headers: getAuthHeaders()
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Unable to load activity.");
        }

        const records = type === "items"
            ? (data.items || [])
            : (data.requests || []);

        renderMyActivity(records, type);
    } catch (error) {
        console.error("My Activity error:", error);
        activityContent.textContent =
            error.message || "Unable to load your activity.";
    }
}


/* DISPLAY USER ACTIVITY */

function renderMyActivity(records, type) {
    activityContent.innerHTML = "";

    if (type === "purchases") {
        renderPurchaseRequests(records);
        return;
    }

    if (records.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "activity-empty";

        const messages = {
            items: "You haven't listed any items yet.",
            repairs: "You haven't submitted any repair requests yet.",
            scrap: "You haven't submitted any scrap requests yet."
        };

        emptyMessage.textContent = messages[type];
        activityContent.appendChild(emptyMessage);
        return;
    }

    records.forEach(function (record) {
        const card = document.createElement("article");
        card.className = "activity-card";

        const title = document.createElement("h3");        const category = document.createElement("span");
        category.className = "activity-category";
        const description = document.createElement("p");
        const location = document.createElement("small");
        location.textContent = "📍 " + record.location;

        if (type === "items") {
            title.textContent = record.name;
            category.textContent = record.category;
            description.textContent = record.description;

            const price = document.createElement("strong");
            price.textContent =
                "₹" + Number(record.price).toLocaleString("en-IN");

            card.append(title, category, description, price, location);

            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "activity-status-btn";
            editButton.textContent = "Edit Listing";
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

            const listingControls = document.createElement("div");
            listingControls.className = "activity-status-controls";
            listingControls.append(editButton, deleteButton);
            card.appendChild(listingControls);
        } else if (type === "repairs") {
            title.textContent = record.itemName;
            category.textContent = record.category;
            description.textContent = record.description;

            card.append(title, category, description, location);
        } else {
            title.textContent = "Scrap Pickup Request";
            category.textContent = record.category;
            description.textContent =
                "Quantity: " + record.quantity + " " + record.unit;

            card.append(title, category, description, location);
        }

        const currentStatus = record.status ||
            (type === "items" ? "Available" : "Pending");

        const statusRow = document.createElement("div");
        statusRow.className = "activity-status-row";

        const statusLabel = document.createElement("span");
        statusLabel.className = "activity-status-label";
        statusLabel.textContent = "Status";

        const statusBadge = document.createElement("span");
        statusBadge.className = "activity-status-badge";
        statusBadge.textContent = currentStatus;
        statusBadge.dataset.status =
            currentStatus.toLowerCase().replace(/\s+/g, "-");

        statusRow.append(statusLabel, statusBadge);
        card.appendChild(statusRow);

        const transitions = {
            items: {
                Available: ["Reserved", "Sold"],
                Reserved: ["Available", "Sold"],
                Sold: []
            },
            repairs: {
                Pending: ["Accepted", "Rejected"],
                Accepted: ["In Progress"],
                Rejected: [],
                "In Progress": ["Completed"],
                Completed: []
            },
            scrap: {
                Pending: ["Accepted", "Rejected"],
                Accepted: ["Pickup Scheduled"],
                Rejected: [],
                "Pickup Scheduled": ["Picked Up"],
                "Picked Up": ["Completed"],
                Completed: []
            }
        };

        const nextStatuses = transitions[type][currentStatus] || [];

        if (nextStatuses.length > 0) {
            const controls = document.createElement("div");
            controls.className = "activity-status-controls";

            const statusSelect = document.createElement("select");
            statusSelect.className = "activity-status-select";
            statusSelect.setAttribute("aria-label", "Change status");

            const placeholder = document.createElement("option");
            placeholder.value = "";
            placeholder.textContent = "Update status...";
            placeholder.selected = true;
            statusSelect.appendChild(placeholder);

            nextStatuses.forEach(function (status) {
                const option = document.createElement("option");
                option.value = status;
                option.textContent = status;
                statusSelect.appendChild(option);
            });

            const updateButton = document.createElement("button");
            updateButton.type = "button";
            updateButton.className = "activity-status-btn";
            updateButton.textContent = "Update";

            updateButton.addEventListener("click", function () {
                if (!statusSelect.value) {
                    alert("Please select a status first.");
                    return;
                }

                updateActivityStatus(type, record._id, statusSelect.value);
            });

            controls.append(statusSelect, updateButton);
            card.appendChild(controls);
        }

        const date = document.createElement("small");
        date.className = "activity-date";
        date.textContent = "Submitted: " +
            new Date(record.createdAt).toLocaleDateString("en-IN");

        card.appendChild(date);
        activityContent.appendChild(card);
    });
}


/* =========================================
   PURCHASE REQUESTS
========================================= */

function renderPurchaseRequests(records) {
    if (records.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "activity-empty";
        emptyMessage.textContent = "You have no purchase requests yet.";
        activityContent.appendChild(emptyMessage);
        return;
    }

    const currentUser = getLoggedInUser();

    records.forEach(function (request) {
        const card = document.createElement("article");
        card.className = "activity-card";

        const item = request.item || {};
        const buyer = request.buyer || {};
        const seller = request.seller || {};

        const isBuyer = currentUser &&
            String(buyer._id) === String(currentUser._id);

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

        const statusBadge = document.createElement("span");
        statusBadge.className = "activity-status-badge";
        statusBadge.textContent = request.status || "Pending";
        statusBadge.dataset.status = (request.status || "Pending")
            .toLowerCase().replace(/\\s+/g, "-");

        statusRow.append(statusLabel, statusBadge);

        const date = document.createElement("small");
        date.className = "activity-date";
        date.textContent = "Requested: " +
            new Date(request.createdAt).toLocaleDateString("en-IN");

        card.append(title, role, price, message, statusRow, date);

        const availableActions = isBuyer
            ? (["Pending", "Accepted"].includes(request.status)
                ? ["Cancelled"] : [])
            : (request.status === "Pending"
                ? ["Accepted", "Rejected"]
                : request.status === "Accepted" ? ["Completed"] : []);

        if (availableActions.length > 0) {
            const controls = document.createElement("div");
            controls.className = "activity-status-controls";

            const select = document.createElement("select");
            select.className = "activity-status-select";
            select.setAttribute("aria-label", "Update purchase request");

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

            const updateButton = document.createElement("button");
            updateButton.type = "button";
            updateButton.className = "activity-status-btn";
            updateButton.textContent = "Update";

            updateButton.addEventListener("click", function () {
                if (!select.value) {
                    alert("Please choose an action.");
                    return;
                }

                updateActivityStatus("purchases", request._id, select.value);
            });

            controls.append(select, updateButton);
            card.appendChild(controls);
        }

        activityContent.appendChild(card);
    });
}


/* =========================================
   EDIT AND DELETE MY LISTINGS
========================================= */

async function editMyListing(item) {
    if (item.status === "Sold") {
        alert("Sold listings cannot be edited.");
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
        const response = await fetch(API_URL + "/items/" + item._id, {
            method: "PUT",
            headers: getAuthHeaders(),
            body: JSON.stringify({
                name: name.trim(),
                category: category.trim(),
                description: description.trim(),
                price: price,
                location: location.trim()
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Unable to update listing.");
        }

        alert(data.message || "Listing updated successfully.");
        loadMyActivity("items");
        loadItems();
    } catch (error) {
        console.error("Edit listing error:", error);
        alert(error.message || "Unable to update listing.");
    }
}


async function deleteMyListing(itemId) {
    if (!confirm("Are you sure you want to delete this listing?")) {
        return;
    }

    try {
        const response = await fetch(API_URL + "/items/" + itemId, {
            method: "DELETE",
            headers: getAuthHeaders()
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Unable to delete listing.");
        }

        alert(data.message || "Listing deleted successfully.");
        loadMyActivity("items");
        loadItems();
    } catch (error) {
        console.error("Delete listing error:", error);
        alert(error.message || "Unable to delete listing.");
    }
}


/* UPDATE ACTIVITY STATUS */

async function updateActivityStatus(type, recordId, newStatus) {
    const endpoints = {
        items: "/items/",
        repairs: "/repairs/",
        scrap: "/scrap/",
        purchases: "/purchase-requests/"
    };

    try {
        const response = await fetch(
            API_URL + endpoints[type] + recordId + "/status",
            {
                method: "PATCH",
                headers: {
                    ...getAuthHeaders(),
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ status: newStatus })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Unable to update status.");
        }

        alert(data.message || "Status updated successfully.");
        loadMyActivity(type);
    } catch (error) {
        console.error("Status update error:", error);
        alert(error.message || "Unable to update status.");
    }
}


/* =========================================
   INITIAL PAGE
========================================= */

showLoginForm();

updateNavbar();

showPage(document.getElementById("home"));