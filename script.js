// ========================================
// NOVELIA - Main JavaScript
// Complete Updated Version
// ========================================


// ========================================
// 1. Theme Toggle
// ========================================

const themeButton = document.getElementById("themeToggle");

function applyTheme(theme) {
    const isDark = theme === "dark";

    document.body.classList.toggle("dark-mode", isDark);

    if (themeButton) {
        themeButton.textContent = isDark
            ? "☀️ الوضع الفاتح"
            : "🌙 الوضع الداكن";
    }
}

const savedTheme = localStorage.getItem("theme") || "light";

applyTheme(savedTheme);

if (themeButton) {
    themeButton.addEventListener("click", function () {
        const newTheme = document.body.classList.contains("dark-mode")
            ? "light"
            : "dark";

        localStorage.setItem("theme", newTheme);
        applyTheme(newTheme);
    });
}


// ========================================
// 2. Helper Functions
// ========================================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const characters = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return characters[character];
    });
}


function normalizeText(text) {
    return String(text || "")
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[أإآ]/g, "ا")
        .replace(/ى/g, "ي")
        .replace(/[^\p{L}\p{N}]/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
}


function getStoredBooks(key) {
    try {
        const data = JSON.parse(localStorage.getItem(key));
        return Array.isArray(data) ? data : [];
    } catch (error) {
        return [];
    }
}


function getBookCover(url) {
    if (!url || typeof url !== "string") {
        return "";
    }

    if (url.startsWith("data:image/")) {
        return url;
    }

    if (url.startsWith("http://")) {
        url = url.replace("http://", "https://");
    }

    return url.startsWith("https://") ? url : "";
}


function getSafeExternalLink(url) {
    if (!url || typeof url !== "string") {
        return "";
    }

    try {
        const parsed = new URL(url);

        if (parsed.protocol === "https:") {
            return parsed.href;
        }
    } catch (error) {
        return "";
    }

    return "";
}


function getBookYear(book) {
    return String(book.year || "").match(/\d{4}/)?.[0] || "";
}


function getBookIdentity(book) {
    const title = normalizeText(book.title);
    const author = normalizeText(book.author);
    const year = getBookYear(book);

    return `${title}|${author}|${year}`;
}


function isSameBook(first, second) {
    if (!first || !second) return false;

    // الملفات المرفوعة لها هوية مستقلة
    if (first.uploaded || second.uploaded) {
        return Boolean(
            first.uploaded &&
            second.uploaded &&
            first.fileId &&
            first.fileId === second.fileId
        );
    }

    const firstTitle = normalizeText(first.title);
    const secondTitle = normalizeText(second.title);

    const firstAuthor = normalizeText(first.author);
    const secondAuthor = normalizeText(second.author);

    if (!firstTitle || firstTitle !== secondTitle) {
        return false;
    }

    if (!firstAuthor || firstAuthor !== secondAuthor) {
        return false;
    }

    const firstYear = getBookYear(first);
    const secondYear = getBookYear(second);

    if (firstYear && secondYear && firstYear !== secondYear) {
        return false;
    }

    return true;
}


function isUnknownAuthor(author) {
    const normalized = normalizeText(author);

    return (
        !normalized ||
        normalized === normalizeText("مؤلف غير معروف")
    );
}


function uniqueArray(items) {
    return [...new Set((items || []).filter(Boolean))];
}


function createUniqueId(prefix = "novelia") {
    if (crypto.randomUUID) {
        return prefix + "-" + crypto.randomUUID();
    }

    return prefix + "-" + Date.now() + "-" +
        Math.random().toString(36).slice(2);
}


// ========================================
// 3. IndexedDB - Uploaded Books Storage
// ========================================

const NOVELIA_DB_NAME = "noveliaBooksDB";
const NOVELIA_DB_VERSION = 1;
const NOVELIA_STORE_NAME = "uploadedBooks";

let noveliaDBPromise = null;


function openNoveliaDB() {
    if (noveliaDBPromise) {
        return noveliaDBPromise;
    }

    noveliaDBPromise = new Promise((resolve, reject) => {

        if (!window.indexedDB) {
            reject(new Error("IndexedDB غير مدعوم في هذا المتصفح."));
            return;
        }

        const request = indexedDB.open(
            NOVELIA_DB_NAME,
            NOVELIA_DB_VERSION
        );

        request.onupgradeneeded = function (event) {
            const db = event.target.result;

            if (!db.objectStoreNames.contains(NOVELIA_STORE_NAME)) {
                db.createObjectStore(NOVELIA_STORE_NAME, {
                    keyPath: "id"
                });
            }
        };

        request.onsuccess = function () {
            resolve(request.result);
        };

        request.onerror = function () {
            reject(request.error || new Error("تعذر فتح قاعدة البيانات."));
        };

        request.onblocked = function () {
            reject(new Error("قاعدة البيانات مشغولة في نافذة أخرى."));
        };
    });

    return noveliaDBPromise;
}


async function saveUploadedBook(file) {
    const db = await openNoveliaDB();

    const id = createUniqueId("uploaded");

    const record = {
        id,
        name: file.name,
        type: file.type,
        size: file.size,
        fileBlob: file,
        addedAt: new Date().toISOString()
    };

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            NOVELIA_STORE_NAME,
            "readwrite"
        );

        const store = transaction.objectStore(NOVELIA_STORE_NAME);

        store.add(record);

        transaction.oncomplete = function () {
            resolve({
                id,
                name: record.name,
                type: record.type,
                size: record.size,
                addedAt: record.addedAt
            });
        };

        transaction.onerror = function () {
            reject(
                transaction.error ||
                new Error("تعذر حفظ الملف.")
            );
        };

        transaction.onabort = function () {
            reject(
                transaction.error ||
                new Error("تم إلغاء عملية حفظ الملف.")
            );
        };
    });
}


async function getUploadedBook(fileId) {
    const db = await openNoveliaDB();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            NOVELIA_STORE_NAME,
            "readonly"
        );

        const request = transaction
            .objectStore(NOVELIA_STORE_NAME)
            .get(fileId);

        request.onsuccess = function () {
            resolve(request.result || null);
        };

        request.onerror = function () {
            reject(request.error);
        };
    });
}


async function deleteUploadedBook(fileId) {
    if (!fileId) return;

    const db = await openNoveliaDB();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            NOVELIA_STORE_NAME,
            "readwrite"
        );

        transaction.objectStore(NOVELIA_STORE_NAME).delete(fileId);

        transaction.oncomplete = function () {
            resolve(true);
        };

        transaction.onerror = function () {
            reject(transaction.error);
        };

        transaction.onabort = function () {
            reject(transaction.error);
        };
    });
}


// ========================================
// 4. Personal Library
// ========================================

// Every saved book gets a stable local ID. This prevents deletion from
// depending on a card's array position, which can change after rendering.
function addStableIds(books) {
    const usedIds = new Set();

    return books.map(book => {
        const safeBook = book && typeof book === "object" ? book : {};
        let id = safeBook.id ? String(safeBook.id) : "";

        if (!id || usedIds.has(id)) {
            id = createUniqueId("book");
        }

        usedIds.add(id);
        return { ...safeBook, id };
    });
}

let myBooks = addStableIds(getStoredBooks("myBooks"));
let favoriteBooks = addStableIds(getStoredBooks("favoriteBooks"));

const myBooksContainer = document.getElementById("myBooks");
const favoriteBooksContainer = document.getElementById("favoriteBooks");


function saveMyBooks() {
    try {
        localStorage.setItem("myBooks", JSON.stringify(myBooks));
        return true;
    } catch (error) {
        console.error("تعذر حفظ المكتبة:", error);
        alert("تعذر حفظ التغييرات. قد تكون مساحة التخزين ممتلئة.");
        return false;
    }
}


function saveFavorites() {
    try {
        localStorage.setItem(
            "favoriteBooks",
            JSON.stringify(favoriteBooks)
        );

        return true;
    } catch (error) {
        console.error("تعذر حفظ المفضلة:", error);
        return false;
    }
}

// Persist IDs added to older saved books so future delete clicks stay stable.
saveMyBooks();
saveFavorites();


// ========================================
// 4.1 Personal Library Upload Interface
// ========================================

function createUploadInterface() {
    if (!myBooksContainer) return;

    if (document.getElementById("noveliaUploadSection")) {
        return;
    }

    const section = document.createElement("div");

    section.id = "noveliaUploadSection";
    section.className = "novelia-upload-section";

    section.innerHTML = `
        <div class="novelia-upload-content">

            <h3>📂 أضيفي كتابًا من جهازك</h3>

            <p>
                ارفعي كتابًا بصيغة PDF أو EPUB ليُحفظ داخل مكتبتك الشخصية.
            </p>

            <label
                for="noveliaUploadInput"
                class="novelia-upload-label">
                ＋ اختيار كتاب من الجهاز
            </label>

            <input
                type="file"
                id="noveliaUploadInput"
                accept=".pdf,.epub,application/pdf,application/epub+zip"
                hidden
            >

            <p
                id="noveliaUploadStatus"
                class="novelia-upload-status"
                aria-live="polite">
            </p>

        </div>
    `;

    myBooksContainer.parentElement.insertBefore(
        section,
        myBooksContainer
    );

    const input = document.getElementById("noveliaUploadInput");

    input.addEventListener("change", handleUploadedBook);
}


async function handleUploadedBook(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    const status = document.getElementById("noveliaUploadStatus");

    const extension = file.name.split(".").pop().toLowerCase();

    if (!["pdf", "epub"].includes(extension)) {
        alert("من فضلك اختاري ملف PDF أو EPUB فقط.");
        event.target.value = "";
        return;
    }

    const maxFileSize = 100 * 1024 * 1024;

    if (file.size > maxFileSize) {
        alert("حجم الملف أكبر من 100 MB. اختاري ملفًا أصغر.");
        event.target.value = "";
        return;
    }

    const duplicate = myBooks.some(book =>
        book.uploaded &&
        book.fileName === file.name &&
        book.fileSize === file.size
    );

    if (duplicate) {
        alert("هذا الملف موجود بالفعل في مكتبتك.");
        event.target.value = "";
        return;
    }

    if (status) {
        status.textContent = "جاري حفظ الكتاب...";
    }

    try {
        const savedFile = await saveUploadedBook(file);

        const title = file.name.replace(/\.(pdf|epub)$/i, "");

        const newBook = {
            id: savedFile.id,
            fileId: savedFile.id,

            title,
            author: "ملف من جهازك",

            year: "غير متاح",

            category: "كتب مرفوعة",

            categories: ["كتب مرفوعة"],

            description: "كتاب تمت إضافته من جهازك.",

            cover: "",

            source: "Local Upload",

            uploaded: true,

            fileName: file.name,
            fileType: extension,
            fileSize: file.size,

            addedAt: savedFile.addedAt
        };

        myBooks.push(newBook);

        if (!saveMyBooks()) {
            myBooks.pop();

            await deleteUploadedBook(savedFile.id);

            throw new Error("تعذر حفظ بيانات الكتاب في المكتبة.");
        }

        displayBooks();

        if (status) {
            status.textContent = "تمت إضافة الكتاب إلى مكتبتك بنجاح! 📚";
        }

        alert("تم رفع الكتاب وحفظه في مكتبتك بنجاح!");

    } catch (error) {
        console.error("Upload error:", error);

        if (status) {
            status.textContent = "تعذر حفظ الملف. حاول مرة أخرى.";
        }

        alert(
            "حدثت مشكلة أثناء حفظ الكتاب. تأكد من مساحة التخزين وحاول مرة أخرى."
        );

    } finally {
        event.target.value = "";
    }
}


// ========================================
// 4.2 Open Book In Reader
// ========================================

function openBookInReader(book) {
    if (!book) return;

    try {
        sessionStorage.setItem(
            "noveliaSelectedBook",
            JSON.stringify(book)
        );

        window.location.href = "reader.html";

    } catch (error) {
        console.error("تعذر فتح الكتاب:", error);
        alert("تعذر فتح بيانات الكتاب. حاول مرة أخرى.");
    }
}


// ========================================
// 4.3 Personal Book Cards
// ========================================

function createPersonalBookCard(book, index, type) {
    const cover = getBookCover(book.cover);

    const isUploaded = book.uploaded === true;

    const readingStatus = isUploaded
        ? "ملف محفوظ على جهازك"
        : getReadingAvailability(book);

    return `
        <div class="book-card">

            ${
                cover
                    ? `<img
                            src="${escapeHTML(cover)}"
                            alt="غلاف ${escapeHTML(book.title)}"
                            loading="lazy"
                       >`
                    : `<div class="book-placeholder">📖</div>`
            }

            <div class="book-info">

                <h3>${escapeHTML(book.title)}</h3>

                <p>${escapeHTML(book.author)}</p>

                <p>${escapeHTML(book.category || "غير محدد")}</p>

                <p>${escapeHTML(readingStatus)}</p>

                ${
                    type === "myBooks"
                        ? `
                            <button
                                type="button"
                                data-action="read-library"
                                data-index="${index}">
                                📖 قراءة الكتاب
                            </button>
                        `
                        : ""
                }

                <button
                    type="button"
                    data-action="remove"
                    data-type="${type}"
                    data-book-id="${escapeHTML(book.id)}">
                    🗑️ حذف
                </button>

            </div>
        </div>
    `;
}


// ========================================
// 4.4 Display Personal Books
// ========================================

function displayBooks() {
    if (myBooksContainer) {

        if (myBooks.length === 0) {
            myBooksContainer.innerHTML =
                "<p>لم تضف أي كتب إلى مكتبتك حتى الآن.</p>";
        } else {
            myBooksContainer.innerHTML = myBooks
                .map((book, index) =>
                    createPersonalBookCard(book, index, "myBooks")
                )
                .join("");
        }
    }

    if (favoriteBooksContainer) {

        if (favoriteBooks.length === 0) {
            favoriteBooksContainer.innerHTML =
                "<p>لم تضف كتبًا إلى المفضلة حتى الآن.</p>";
        } else {
            favoriteBooksContainer.innerHTML = favoriteBooks
                .map((book, index) =>
                    createPersonalBookCard(book, index, "favorites")
                )
                .join("");
        }
    }
}


createUploadInterface();
displayBooks();


// ========================================
// 5. Add New Book
// ========================================

const addBookForm = document.getElementById("addBookForm");

if (addBookForm) {
    addBookForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const title =
            document.getElementById("bookTitle")?.value.trim();

        const author =
            document.getElementById("bookAuthor")?.value.trim();

        const category =
            document.getElementById("bookCategory")?.value.trim();

        const description =
            document.getElementById("bookDescription")?.value.trim();

        const coverInput = document.getElementById("bookCover");
        const coverFile = coverInput?.files?.[0];

        if (!title || !author) {
            alert("من فضلك أدخل اسم الكتاب واسم المؤلف.");
            return;
        }

        if (coverFile && !coverFile.type.startsWith("image/")) {
            alert("من فضلك اختر ملف صورة صالح.");
            return;
        }

        if (coverFile && coverFile.size > 5 * 1024 * 1024) {
            alert("حجم الصورة كبير. اختر صورة أقل من 5 MB.");
            return;
        }

        function saveNewBook(cover) {
            const newBook = {
                id: createUniqueId("personal"),

                title,
                author,

                year: "غير متاح",

                category: category || "غير محدد",

                categories: category ? [category] : [],

                description: description || "لا يوجد وصف متاح.",

                cover: cover || "",

                source: "Personal Library"
            };

            myBooks.push(newBook);

            if (!saveMyBooks()) {
                myBooks.pop();
                return;
            }

            displayBooks();

            addBookForm.reset();

            alert("تمت إضافة الكتاب إلى مكتبتك بنجاح!");
        }

        if (coverFile) {
            const reader = new FileReader();

            reader.onload = function () {
                saveNewBook(reader.result);
            };

            reader.onerror = function () {
                alert("حدثت مشكلة أثناء قراءة صورة الكتاب.");
            };

            reader.readAsDataURL(coverFile);

        } else {
            saveNewBook("");
        }
    });
}


// ========================================
// 6. Remove Books - Stable ID Version
// Library + Favorites
// ========================================

document.addEventListener("click", async function (event) {
    const target = event.target;

    if (!(target instanceof Element)) return;

    const removeButton = target.closest('button[data-action="remove"]');
    if (!removeButton || removeButton.disabled) return;

    event.preventDefault();
    event.stopPropagation();

    const type = removeButton.dataset.type;
    const bookId = removeButton.dataset.bookId;

    const targetArray =
        type === "myBooks" ? myBooks :
        type === "favorites" ? favoriteBooks :
        null;

    if (!targetArray || !bookId) {
        console.error("NOVELIA delete: missing list or book ID", { type, bookId });
        return;
    }

    // Find by stable ID, never by the visual card index.
    const index = targetArray.findIndex(book => String(book.id) === bookId);
    if (index === -1) {
        console.error("NOVELIA delete: book was not found", { type, bookId });
        displayBooks();
        return;
    }

    const book = targetArray[index];
    const confirmed = window.confirm(`هل تريد حذف "${book.title || "هذا الكتاب"}"؟`);
    if (!confirmed) return;

    removeButton.disabled = true;

    // Remove the item, then persist. If persistence fails, restore it.
    targetArray.splice(index, 1);

    const saved = type === "myBooks" ? saveMyBooks() : saveFavorites();

    if (!saved) {
        targetArray.splice(index, 0, book);
        displayBooks();
        return;
    }

    // Refresh both personal sections immediately.
    displayBooks();

    // Refresh search cards too, but do not let a search-render error
    // undo a successful library deletion.
    if (typeof displaySearchResults === "function") {
        try {
            displaySearchResults();
        } catch (renderError) {
            console.error("NOVELIA search refresh error:", renderError);
        }
    }

    // Uploaded file cleanup is separate from removing its library entry.
    // A database cleanup issue must not put the book back in the UI.
    if (type === "myBooks" && book.uploaded === true && book.fileId) {
        try {
            await deleteUploadedBook(book.fileId);
        } catch (dbError) {
            console.error("NOVELIA uploaded-file cleanup error:", dbError);
            alert("تم حذف الكتاب من المكتبة، لكن تعذر حذف الملف المخزن داخليًا.");
        }
    }

}, true);


// ========================================
// 7. Global Books Search
// ========================================

const searchInput = document.getElementById("searchBooks");

const searchTypeSelect =
    document.getElementById("searchType") ||
    document.getElementById("searchTypeSelect");

const searchResults = document.getElementById("searchResults");

const categoryFilter = document.getElementById("categoryFilter");

const loadMoreButton = document.getElementById("loadMoreBooks");


let displayedBooks = [];

let currentQuery = "";
let currentSearchType = "all";

let isLoading = false;
let searchTimer = null;

let searchRequestId = 0;
let searchController = null;

const BOOKS_PER_PAGE = 20;

// Google Books quota can be exhausted for the current project.
// Once a 429 response is received, stop sending more requests in this tab.
let googleQuotaBlocked = false;


function createSourcePagination() {
    return {
        google: {
            page: 0,
            hasMore: true
        },

        openLibrary: {
            page: 0,
            hasMore: true
        },

        internetArchive: {
            page: 0,
            hasMore: true
        }
    };
}


let sourcePagination = createSourcePagination();


// ========================================
// 7.1 Convert Google Books Results
// ========================================

function convertGoogleBook(book) {
    const info = book.volumeInfo || {};
    const access = book.accessInfo || {};

    let cover = info.imageLinks?.thumbnail || "";

    if (cover.startsWith("http://")) {
        cover = cover.replace("http://", "https://");
    }

    const categories = Array.isArray(info.categories)
        ? info.categories
        : [];

    return {
        id: book.id || "",

        title: info.title || "عنوان غير متاح",

        author: (info.authors || ["مؤلف غير معروف"]).join(", "),

        year: info.publishedDate || "غير متاح",

        category: categories[0] || "غير محدد",

        categories,

        description: info.description || "لا يوجد وصف متاح.",

        cover,

        source: "Google Books",

        link: info.infoLink || "",

        previewLink: info.previewLink || "",

        webReaderLink: access.webReaderLink || "",

        viewability: access.viewability || "UNKNOWN",

        embeddable: access.embeddable === true,

        publicDomain: access.publicDomain === true,

        accessViewStatus: access.accessViewStatus || "NONE",

        pdfAvailable: access.pdf?.isAvailable === true,

        epubAvailable: access.epub?.isAvailable === true,

        sourceOptions: []
    };
}


// ========================================
// 7.2 Convert Open Library Results
// ========================================

function convertOpenLibraryBook(book) {
    let cover = "";

    if (book.cover_i) {
        cover =
            "https://covers.openlibrary.org/b/id/" +
            book.cover_i +
            "-M.jpg";
    }

    const subjects = Array.isArray(book.subject)
        ? book.subject
        : [];

    return {
        id: book.key || "",

        title: book.title || "عنوان غير متاح",

        author: (book.author_name || ["مؤلف غير معروف"]).join(", "),

        year: book.first_publish_year || "غير متاح",

        category: subjects[0] || "غير محدد",

        categories: subjects,

        description: "لا يوجد وصف متاح.",

        cover,

        source: "Open Library",

        link: book.key
            ? "https://openlibrary.org" + book.key
            : "",

        workKey: book.key || "",

        ebookAccess: book.ebook_access || "no_ebook",

        archiveIds: Array.isArray(book.ia) ? book.ia : [],

        editions: Array.isArray(book.edition_key)
            ? book.edition_key
            : [],

        availability: book.availability || null,

        sourceOptions: []
    };
}


// ========================================
// 7.3 Convert Internet Archive Results
// ========================================

function convertInternetArchiveBook(book) {
    const creators = Array.isArray(book.creator)
        ? book.creator
        : book.creator
            ? [book.creator]
            : ["مؤلف غير معروف"];

    const subjects = Array.isArray(book.subject)
        ? book.subject
        : book.subject
            ? [book.subject]
            : [];

    const description = Array.isArray(book.description)
        ? book.description[0]
        : book.description;

    const identifier = book.identifier || "";

    return {
        id: identifier,
        title: book.title || "عنوان غير متاح",
        author: creators.join(", "),
        year: book.year || book.date || "غير متاح",
        category: subjects[0] || "غير محدد",
        categories: subjects,
        description: description || "لا يوجد وصف متاح.",
        cover: identifier
            ? "https://archive.org/services/img/" + encodeURIComponent(identifier)
            : "",
        source: "Internet Archive",
        link: identifier
            ? "https://archive.org/details/" + encodeURIComponent(identifier)
            : "",
        archiveIdentifier: identifier,
        sourceOptions: []
    };
}


// ========================================
// 7.3 Get All Book Sources
// ========================================

function getBookSources(book) {
    if (!book) return [];

    return [
        book,
        ...(Array.isArray(book.sourceOptions)
            ? book.sourceOptions.filter(
                source => source && typeof source === "object"
            )
            : [])
    ];
}


// ========================================
// 7.4 Reading Availability
// ========================================

function getReadingAvailability(book) {
    const sources = getBookSources(book);

    const openLibraryPublic = sources.some(source =>
        source.source === "Open Library" &&
        source.ebookAccess === "public" &&
        Array.isArray(source.archiveIds) &&
        source.archiveIds.length > 0
    );

    if (openLibraryPublic) {
        return "متاح للقراءة العامة";
    }

    const googleFullInside = sources.some(source =>
        source.source === "Google Books" &&
        source.viewability === "ALL_PAGES" &&
        source.embeddable === true
    );

    if (googleFullInside) {
        return "متاح للقراءة الكاملة داخل NOVELIA";
    }

    const googleFullExternal = sources.some(source =>
        source.source === "Google Books" &&
        source.viewability === "ALL_PAGES"
    );

    if (googleFullExternal) {
        return "قراءة كاملة متاحة على Google Books";
    }

    const googlePartialInside = sources.some(source =>
        source.source === "Google Books" &&
        source.viewability === "PARTIAL" &&
        source.embeddable === true
    );

    if (googlePartialInside) {
        return "متاح للمعاينة داخل NOVELIA";
    }

    const googlePartialExternal = sources.some(source =>
        source.source === "Google Books" &&
        source.viewability === "PARTIAL"
    );

    if (googlePartialExternal) {
        return "معاينة متاحة على Google Books";
    }

    const borrowable = sources.some(source =>
        source.source === "Open Library" &&
        source.ebookAccess === "borrowable" &&
        Array.isArray(source.archiveIds) &&
        source.archiveIds.length > 0
    );

    if (borrowable) {
        return "متاح للاستعارة";
    }

    const restricted = sources.some(source =>
        source.source === "Open Library" &&
        source.ebookAccess === "printdisabled"
    );

    if (restricted) {
        return "إتاحة خاصة";
    }

    const externalPreview = sources.some(source =>
        source.source === "Google Books" &&
        Boolean(
            source.previewLink ||
            source.webReaderLink
        )
    );

    if (externalPreview) {
        return "رابط معاينة خارجي متاح";
    }

    const internetArchiveSource = sources.some(source =>
        source.source === "Internet Archive" &&
        Boolean(source.archiveIdentifier || source.link)
    );

    if (internetArchiveSource) {
        return "صفحة الكتاب متاحة على Internet Archive؛ تختلف إمكانية القراءة حسب النسخة";
    }

    return "لا توجد نسخة رقمية مؤكدة";
}


// ========================================
// 7.5 Reading Support
// ========================================

function getInternalReadingSource(book) {
    const sources = getBookSources(book);

    const openLibrary = sources.find(source =>
        source.source === "Open Library" &&
        source.ebookAccess === "public" &&
        Array.isArray(source.archiveIds) &&
        source.archiveIds.length > 0
    );

    if (openLibrary) {
        return {
            type: "openlibrary",
            data: openLibrary
        };
    }

    const google = sources.find(source =>
        source.source === "Google Books" &&
        source.id &&
        source.embeddable === true &&
        ["ALL_PAGES", "PARTIAL"].includes(source.viewability)
    );

    if (google) {
        return {
            type: "google",
            data: google
        };
    }

    return null;
}


function getExternalPreviewSource(book) {
    const sources = getBookSources(book);

    return sources.find(source =>
        source.source === "Google Books" &&
        (
            source.previewLink ||
            source.webReaderLink ||
            source.link
        )
    ) || null;
}


function getBorrowableSource(book) {
    const sources = getBookSources(book);

    return sources.find(source =>
        source.source === "Open Library" &&
        source.ebookAccess === "borrowable" &&
        (
            (Array.isArray(source.archiveIds) &&
                source.archiveIds.length > 0) ||
            source.link
        )
    ) || null;
}


function canReadInsideNovelia(book) {
    return Boolean(getInternalReadingSource(book));
}


// ========================================
// 7.6 Unique Book Key
// ========================================

function getBookUniqueKey(book) {
    const title = normalizeText(book.title);
    const author = normalizeText(book.author);
    const year = getBookYear(book);

    if (isUnknownAuthor(book.author)) {
        return [
            title,
            author,
            year,
            book.source,
            book.id
        ].join("|");
    }

    return [
        title,
        author,
        year
    ].join("|");
}


// ========================================
// 7.7 Book Quality Score
// ========================================

function getBookQualityScore(book) {
    let score = 0;

    if (book.cover) score += 1;

    if (
        book.description &&
        book.description !== "لا يوجد وصف متاح."
    ) {
        score += 1;
    }

    if (book.source === "Google Books") {
        if (book.viewability === "ALL_PAGES") score += 6;
        else if (book.viewability === "PARTIAL") score += 4;

        if (book.embeddable) score += 2;

        if (book.previewLink) score += 1;
    }

    if (book.source === "Open Library") {
        if (book.ebookAccess === "public") score += 6;
        else if (book.ebookAccess === "borrowable") score += 4;
        else if (book.ebookAccess === "printdisabled") score += 3;
    }

    return score;
}


// ========================================
// 7.8 Merge Duplicate Books
// ========================================

function getBookSourceOption(book) {
    return {
        source: book.source || "",

        id: book.id || "",

        link: book.link || "",

        cover: book.cover || "",

        previewLink: book.previewLink || "",

        webReaderLink: book.webReaderLink || "",

        viewability: book.viewability || "",

        embeddable: book.embeddable === true,

        ebookAccess: book.ebookAccess || "",

        archiveIds: Array.isArray(book.archiveIds)
            ? book.archiveIds
            : [],

        workKey: book.workKey || "",

        editions: Array.isArray(book.editions)
            ? book.editions
            : [],

        availability: book.availability || null
    };
}


function mergeBookRecords(firstBook, secondBook) {
    const options = [
        getBookSourceOption(firstBook),
        getBookSourceOption(secondBook),
        ...(firstBook.sourceOptions || []),
        ...(secondBook.sourceOptions || [])
    ];

    const uniqueOptions = [];

    options.forEach(function (option) {
        if (!option.source || !option.id) return;

        const exists = uniqueOptions.some(item =>
            item.source === option.source &&
            item.id === option.id
        );

        if (!exists) {
            uniqueOptions.push(option);
        }
    });

    const preferredBook =
        getBookQualityScore(secondBook) >
        getBookQualityScore(firstBook)
            ? secondBook
            : firstBook;

    const otherBook =
        preferredBook === firstBook
            ? secondBook
            : firstBook;

    const categories = uniqueArray([
        ...(firstBook.categories || []),
        ...(secondBook.categories || []),
        firstBook.category,
        secondBook.category
    ]);

    return {
        ...preferredBook,

        sourceOptions: uniqueOptions,

        categories,

        category:
            preferredBook.category &&
            preferredBook.category !== "غير محدد"
                ? preferredBook.category
                : otherBook.category,

        description:
            preferredBook.description &&
            preferredBook.description !== "لا يوجد وصف متاح."
                ? preferredBook.description
                : otherBook.description,

        cover:
            preferredBook.cover ||
            otherBook.cover ||
            ""
    };
}


function removeDuplicateBooks(books) {
    const uniqueBooks = [];

    books.forEach(function (book) {
        const existingIndex = uniqueBooks.findIndex(existing =>
            isSameBook(existing, book)
        );

        if (existingIndex === -1) {
            uniqueBooks.push(book);
        } else {
            uniqueBooks[existingIndex] = mergeBookRecords(
                uniqueBooks[existingIndex],
                book
            );
        }
    });

    return uniqueBooks;
}


// ========================================
// 7.9 Search Relevance
// ========================================

function getSearchRelevance(book, query) {
    const normalizedQuery = normalizeText(query);

    const normalizedTitle = normalizeText(book.title);

    const normalizedAuthor = normalizeText(book.author);

    let score = 0;

    if (normalizedTitle === normalizedQuery) {
        score += 100;
    } else if (normalizedTitle.startsWith(normalizedQuery)) {
        score += 60;
    } else if (normalizedTitle.includes(normalizedQuery)) {
        score += 40;
    }

    if (normalizedAuthor === normalizedQuery) {
        score += 35;
    } else if (normalizedAuthor.includes(normalizedQuery)) {
        score += 25;
    }

    const queryWords = normalizedQuery
        .split(/\s+/)
        .filter(Boolean);

    if (queryWords.length > 1) {
        const matchedWords = queryWords.filter(word =>
            normalizedTitle.includes(word) ||
            normalizedAuthor.includes(word)
        );

        score += matchedWords.length * 5;
    }

    return score;
}


// ========================================
// 7.10 Search Google Books
// ========================================

async function searchGoogleBooks(query, page, type, signal) {
    let searchQuery = query;

    if (type === "book") {
        searchQuery = "intitle:" + query;
    } else if (type === "author") {
        searchQuery = "inauthor:" + query;
    }

    const startIndex = (page - 1) * BOOKS_PER_PAGE;

    const url =
        "https://www.googleapis.com/books/v1/volumes?q=" +
        encodeURIComponent(searchQuery) +
        "&maxResults=" + BOOKS_PER_PAGE +
        "&startIndex=" + startIndex +
        "&orderBy=relevance" +
        "&printType=books";

    const response = await fetch(url, { signal });

    if (!response.ok) {
        if (response.status === 429) {
            googleQuotaBlocked = true;
        }
        throw new Error("Google Books search failed: HTTP " + response.status);
    }

    const data = await response.json();

    const items = data.items || [];

    return {
        books: items.map(convertGoogleBook),

        hasMore:
            (data.totalItems || 0) >
            startIndex + items.length
    };
}


// ========================================
// 7.11 Search Open Library
// ========================================

async function searchOpenLibrary(query, page, type, signal) {
    let parameter = "q";

    if (type === "book") {
        parameter = "title";
    } else if (type === "author") {
        parameter = "author";
    }

    const fields = [
        "key",
        "title",
        "author_name",
        "first_publish_year",
        "subject",
        "cover_i",
        "ebook_access",
        "ia",
        "edition_key",
        "availability"
    ].join(",");

    const url =
        "https://openlibrary.org/search.json?" +
        parameter + "=" + encodeURIComponent(query) +
        "&limit=" + BOOKS_PER_PAGE +
        "&page=" + page +
        "&fields=" + encodeURIComponent(fields);

    const response = await fetch(url, { signal });

    if (!response.ok) {
        throw new Error("Open Library search failed");
    }

    const data = await response.json();

    const docs = data.docs || [];

    return {
        books: docs.map(convertOpenLibraryBook),

        hasMore:
            (data.numFound || 0) >
            page * BOOKS_PER_PAGE
    };
}


// ========================================
// 7.12 Search Internet Archive
// ========================================

async function searchInternetArchive(query, page, type, signal) {
    let searchExpression;
    const safeQuery = query.replace(/[\[\]{}^"~*?:\\]/g, " ").trim();

    if (type === "book") {
        searchExpression = "title:(" + safeQuery + ") AND mediatype:texts";
    } else if (type === "author") {
        searchExpression = "creator:(" + safeQuery + ") AND mediatype:texts";
    } else {
        searchExpression = "(" + safeQuery + ") AND mediatype:texts";
    }

    const params = new URLSearchParams();
    params.set("q", searchExpression);
    params.set("rows", String(BOOKS_PER_PAGE));
    params.set("page", String(page));
    params.set("output", "json");
    params.set("fl[]", "identifier");
    params.append("fl[]", "title");
    params.append("fl[]", "creator");
    params.append("fl[]", "year");
    params.append("fl[]", "date");
    params.append("fl[]", "subject");
    params.append("fl[]", "description");

    const response = await fetch(
        "https://archive.org/advancedsearch.php?" + params.toString(),
        { signal }
    );

    if (!response.ok) {
        throw new Error("Internet Archive search failed: HTTP " + response.status);
    }

    const data = await response.json();
    const responseData = data.response || {};
    const docs = responseData.docs || [];

    return {
        books: docs.map(convertInternetArchiveBook),
        hasMore: (responseData.numFound || 0) > page * BOOKS_PER_PAGE
    };
}


// ========================================
// 7.13 Category Matching
// ========================================

const categoryKeywords = {
    novel: [
        "novel", "fiction", "literature",
        "رواية", "روايات", "أدب", "قصص", "قصة"
    ],

    fantasy: [
        "fantasy", "magic", "myth",
        "خيال", "فانتازيا", "سحر", "أساطير"
    ],

    romance: [
        "romance", "love", "romantic",
        "رومانسي", "رومانسية", "حب", "عاطفي"
    ],

    science: [
        "science", "technology", "physics",
        "biology", "scientific", "علم", "علوم",
        "معرفة", "تكنولوجيا", "فيزياء", "أحياء"
    ],

    history: [
        "history", "historical", "civilization",
        "تاريخ", "تاريخي", "حضارة"
    ]
};


function filterBooksByCategory(books) {
    const selectedCategory = categoryFilter?.value;

    if (!selectedCategory || selectedCategory === "all") {
        return books;
    }

    const keywords = categoryKeywords[selectedCategory] || [
        selectedCategory
    ];

    return books.filter(function (book) {
        const categoryText = normalizeText([
            book.category,
            ...(book.categories || [])
        ].join(" "));

        const titleText = normalizeText(book.title);

        const descriptionText = normalizeText(book.description);

        return keywords.some(function (keyword) {
            const normalizedKeyword = normalizeText(keyword);

            return (
                categoryText.includes(normalizedKeyword) ||
                titleText.includes(normalizedKeyword) ||
                descriptionText.includes(normalizedKeyword)
            );
        });
    });
}


// ========================================
// 8. Book Cards
// ========================================

function createBookCard(book, index) {
    const cover = getBookCover(book.cover);

    const isFavorite = favoriteBooks.some(favorite =>
        isSameBook(favorite, book)
    );

    const alreadyInLibrary = myBooks.some(item =>
        isSameBook(item, book)
    );

    return `
        <div class="book-card">

            ${
                cover
                    ? `<img
                            src="${escapeHTML(cover)}"
                            alt="غلاف ${escapeHTML(book.title)}"
                            loading="lazy"
                       >`
                    : `<div class="book-placeholder">📖</div>`
            }

            <div class="book-info">

                <h3>${escapeHTML(book.title)}</h3>

                <p>${escapeHTML(book.author)}</p>

                <p>${escapeHTML(book.year)}</p>

                <p>${escapeHTML(getReadingAvailability(book))}</p>

                <button
                    type="button"
                    data-action="open"
                    data-index="${index}">
                    تفاصيل الكتاب
                </button>

                <button
                    type="button"
                    data-action="favorite"
                    data-index="${index}">
                    ${isFavorite ? "❤️ إزالة من المفضلة" : "🤍 أضف للمفضلة"}
                </button>

                <button
                    type="button"
                    data-action="library"
                    data-index="${index}"
                    ${alreadyInLibrary ? "disabled" : ""}>
                    ${alreadyInLibrary ? "✓ في مكتبتي" : "＋ مكتبتي"}
                </button>

            </div>
        </div>
    `;
}


// ========================================
// 8.1 Display Search Results
// ========================================

function displaySearchResults(message = "") {
    if (!searchResults) return;

    const filteredBooks = filterBooksByCategory(displayedBooks);

    let html = "";

    if (message) {
        html += `
            <p class="search-notice">
                ${escapeHTML(message)}
            </p>
        `;
    }

    if (filteredBooks.length === 0) {
        html += displayedBooks.length === 0
            ? "<p>لم يتم العثور على نتائج. جرب كلمة بحث مختلفة.</p>"
            : "<p>لا توجد كتب في هذا التصنيف.</p>";

        searchResults.innerHTML = html;
        return;
    }

    html += filteredBooks.map(function (book) {
        const originalIndex = displayedBooks.indexOf(book);
        return createBookCard(book, originalIndex);
    }).join("");

    searchResults.innerHTML = html;
}


// ========================================
// 9. Search Function
// ========================================

async function searchBooks() {
    if (!searchInput || !searchResults) return;

    const query = searchInput.value.trim();

    searchRequestId++;

    const requestId = searchRequestId;

    if (searchController) {
        searchController.abort();
    }

    isLoading = false;

    if (query.length < 2) {
        currentQuery = "";
        displayedBooks = [];
        sourcePagination = createSourcePagination();

        searchResults.innerHTML =
            "<p>اكتب حرفين على الأقل للبحث عن كتاب.</p>";

        if (loadMoreButton) {
            loadMoreButton.style.display = "none";
            loadMoreButton.disabled = false;
            loadMoreButton.textContent = "تحميل المزيد من الكتب";
        }

        return;
    }

    currentQuery = query;
    currentSearchType = searchTypeSelect?.value || "all";

    sourcePagination = createSourcePagination();
    displayedBooks = [];

    searchController = new AbortController();

    searchResults.innerHTML = "<p>جاري البحث عن الكتب...</p>";

    if (loadMoreButton) {
        loadMoreButton.style.display = "none";
        loadMoreButton.disabled = true;
    }

    await loadBooksPage(
        requestId,
        searchController.signal
    );
}


// ========================================
// 9.1 Load More Results
// ========================================

async function loadBooksPage(
    requestId = searchRequestId,
    signal = searchController?.signal
) {
    if (!currentQuery || isLoading) return;

    const query = currentQuery;
    const searchType = currentSearchType;

    const googlePage = sourcePagination.google.page + 1;
    const openLibraryPage = sourcePagination.openLibrary.page + 1;

    const shouldSearchGoogle =
        !googleQuotaBlocked && sourcePagination.google.hasMore;

    const shouldSearchOpenLibrary =
        sourcePagination.openLibrary.hasMore;

    const shouldSearchInternetArchive =
        sourcePagination.internetArchive.hasMore;

    if (!shouldSearchGoogle && !shouldSearchOpenLibrary && !shouldSearchInternetArchive) {
        if (loadMoreButton) {
            loadMoreButton.style.display = "none";
        }
        return;
    }

    isLoading = true;

    if (loadMoreButton) {
        loadMoreButton.disabled = true;
        loadMoreButton.textContent = "جاري التحميل...";
    }

    try {
        const requests = [];

        if (shouldSearchGoogle) {
            requests.push({
                source: "google",
                page: googlePage,
                promise: searchGoogleBooks(
                    query,
                    googlePage,
                    searchType,
                    signal
                )
            });
        }

        if (shouldSearchOpenLibrary) {
            requests.push({
                source: "openLibrary",
                page: openLibraryPage,
                promise: searchOpenLibrary(
                    query,
                    openLibraryPage,
                    searchType,
                    signal
                )
            });
        }

        if (shouldSearchInternetArchive) {
            const internetArchivePage = sourcePagination.internetArchive.page + 1;
            requests.push({
                source: "internetArchive",
                page: internetArchivePage,
                promise: searchInternetArchive(
                    query,
                    internetArchivePage,
                    searchType,
                    signal
                )
            });
        }

        const results = await Promise.allSettled(
            requests.map(item => item.promise)
        );

        if (requestId !== searchRequestId) return;

        let newBooks = [];
        let successCount = 0;
        let failedCount = 0;

        results.forEach(function (result, index) {
            const request = requests[index];
            const pagination = sourcePagination[request.source];

            if (result.status === "fulfilled") {
                successCount++;

                pagination.page = request.page;
                pagination.hasMore = result.value.hasMore;

                newBooks = newBooks.concat(result.value.books);

            } else {
                if (result.reason?.name === "AbortError") return;

                failedCount++;

                console.error(
                    request.source + " search error:",
                    result.reason
                );
            }
        });

        if (successCount === 0) {
            if (failedCount > 0) {
                searchResults.innerHTML =
                    "<p>تعذر الاتصال بمصادر البحث. تأكد من اتصال الإنترنت وحاول مرة أخرى.</p>";
            }

            if (loadMoreButton) {
                loadMoreButton.style.display = "block";
                loadMoreButton.textContent = "إعادة المحاولة";
            }

            return;
        }

        newBooks.sort((a, b) =>
            getSearchRelevance(b, query) -
            getSearchRelevance(a, query)
        );

        displayedBooks = removeDuplicateBooks(
            displayedBooks.concat(newBooks)
        );

        const warningMessage = failedCount > 0
            ? "بعض نتائج البحث قد لا تظهر بسبب تعذر الاتصال بأحد المصادر."
            : "";

        displaySearchResults(warningMessage);

        const hasMoreResults =
            (!googleQuotaBlocked && sourcePagination.google.hasMore) ||
            sourcePagination.openLibrary.hasMore ||
            sourcePagination.internetArchive.hasMore;

        if (loadMoreButton) {
            loadMoreButton.style.display =
                hasMoreResults || failedCount > 0
                    ? "block"
                    : "none";

            loadMoreButton.textContent =
                failedCount > 0
                    ? "إعادة المحاولة"
                    : "تحميل المزيد من الكتب";
        }

    } catch (error) {
        if (requestId !== searchRequestId) return;

        if (error.name !== "AbortError") {
            console.error("Search error:", error);

            searchResults.innerHTML =
                "<p>حدث خطأ أثناء البحث. حاول مرة أخرى.</p>";

            if (loadMoreButton) {
                loadMoreButton.style.display = "block";
                loadMoreButton.textContent = "إعادة المحاولة";
            }
        }

    } finally {
        if (requestId === searchRequestId) {
            isLoading = false;

            if (loadMoreButton) {
                loadMoreButton.disabled = false;

                if (loadMoreButton.textContent === "جاري التحميل...") {
                    loadMoreButton.textContent =
                        "تحميل المزيد من الكتب";
                }
            }
        }
    }
}


// ========================================
// 10. Search Events
// ========================================

if (searchInput) {
    searchInput.addEventListener("input", function () {
        clearTimeout(searchTimer);

        searchTimer = setTimeout(function () {
            searchBooks();
        }, 500);
    });
}


if (searchTypeSelect) {
    searchTypeSelect.addEventListener("change", function () {
        if (searchInput?.value.trim().length >= 2) {
            searchBooks();
        }
    });
}


if (categoryFilter) {
    categoryFilter.addEventListener("change", function () {
        displaySearchResults();
    });
}


if (loadMoreButton) {
    loadMoreButton.style.display = "none";

    loadMoreButton.addEventListener("click", function () {
        if (isLoading || !currentQuery) return;

        loadBooksPage(
            searchRequestId,
            searchController?.signal
        );
    });
}


// ========================================
// 11. Favorites
// ========================================

function toggleFavorite(book) {
    const existingIndex = favoriteBooks.findIndex(favorite =>
        isSameBook(favorite, book)
    );

    if (existingIndex !== -1) {
        favoriteBooks.splice(existingIndex, 1);
    } else {
        favoriteBooks.push({ ...book });
    }

    saveFavorites();
    displayBooks();
    displaySearchResults();
}


// ========================================
// 12. Add Book To Personal Library
// ========================================

function addBookToLibrary(book) {
    const alreadyExists = myBooks.some(item =>
        isSameBook(item, book)
    );

    if (alreadyExists) {
        alert("الكتاب موجود بالفعل في مكتبتك!");
        return;
    }

    myBooks.push({ ...book });

    if (!saveMyBooks()) {
        myBooks.pop();
        return;
    }

    displayBooks();
    displaySearchResults();

    alert("تمت إضافة الكتاب إلى مكتبتك بنجاح! 📚");
}


// ========================================
// 13. Book Details Popup
// ========================================

const bookPopup = document.getElementById("bookPopup");

const popupBookDetails =
    document.getElementById("popupBookDetails");

const closePopupButton =
    document.getElementById("closePopup");


let popupRequestId = 0;


function closeBookPopup() {
    if (!bookPopup) return;

    popupRequestId++;

    bookPopup.style.display = "none";
    bookPopup.setAttribute("aria-hidden", "true");
}


if (closePopupButton) {
    closePopupButton.addEventListener(
        "click",
        closeBookPopup
    );
}


if (bookPopup) {
    bookPopup.addEventListener("click", function (event) {
        if (event.target === bookPopup) {
            closeBookPopup();
        }
    });
}


document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
        closeBookPopup();
    }
});


// ========================================
// 13.1 Open Book Details
// ========================================

async function openBookDetails(book) {
    if (!bookPopup || !popupBookDetails) return;

    const currentPopupRequest = ++popupRequestId;

    let description =
        book.description || "لا يوجد وصف متاح.";

    popupBookDetails.innerHTML =
        "<p>جاري تحميل تفاصيل الكتاب...</p>";

    bookPopup.style.display = "flex";
    bookPopup.setAttribute("aria-hidden", "false");

    const openLibrarySource = getBookSources(book).find(source =>
        source.source === "Open Library" &&
        source.workKey
    );

    if (openLibrarySource) {
        try {
            const response = await fetch(
                "https://openlibrary.org" +
                openLibrarySource.workKey +
                ".json"
            );

            if (response.ok) {
                const details = await response.json();

                if (details.description) {
                    description =
                        typeof details.description === "string"
                            ? details.description
                            : details.description.value || description;
                }
            }
        } catch (error) {
            console.log("Could not load extra book details.");
        }
    }

    if (currentPopupRequest !== popupRequestId) return;

    const cover = getBookCover(book.cover);

    const internalSource = getInternalReadingSource(book);
    const externalPreview = getExternalPreviewSource(book);
    const borrowableSource = getBorrowableSource(book);

    const internetArchiveSource = getBookSources(book).find(source =>
        source.source === "Internet Archive" && source.link
    );

    const internetArchiveLink = internetArchiveSource
        ? getSafeExternalLink(internetArchiveSource.link)
        : "";

    const primarySourceLink =
        getSafeExternalLink(book.link);

    const previewLink = externalPreview
        ? getSafeExternalLink(
            externalPreview.previewLink ||
            externalPreview.webReaderLink ||
            externalPreview.link
        )
        : "";

    const borrowLink = borrowableSource
        ? getSafeExternalLink(borrowableSource.link)
        : "";

    popupBookDetails.innerHTML = `
        ${
            cover
                ? `<img
                        src="${escapeHTML(cover)}"
                        alt="غلاف الكتاب"
                   >`
                : `<div class="book-placeholder">📖</div>`
        }

        <h2>${escapeHTML(book.title)}</h2>

        <p>
            <strong>المؤلف:</strong>
            ${escapeHTML(book.author)}
        </p>

        <p>
            <strong>سنة النشر:</strong>
            ${escapeHTML(book.year)}
        </p>

        <p>
            <strong>التصنيف:</strong>
            ${escapeHTML(
                (book.categories || [book.category])
                    .filter(Boolean)
                    .slice(0, 5)
                    .join("، ")
            )}
        </p>

        <p>
            <strong>مصدر الكتاب:</strong>
            ${escapeHTML(book.source)}
        </p>

        <p>
            <strong>حالة الإتاحة:</strong>
            ${escapeHTML(getReadingAvailability(book))}
        </p>

        <p><strong>الوصف:</strong></p>

        <p>${escapeHTML(description)}</p>

        ${
            internalSource
                ? `
                    <button
                        type="button"
                        id="readBookButton">
                        📖 اقرأ داخل NOVELIA
                    </button>
                  `
                : ""
        }

        ${
            previewLink
                ? `
                    <a
                        class="external-preview-button"
                        href="${escapeHTML(previewLink)}"
                        target="_blank"
                        rel="noopener noreferrer">
                        👁️ معاينة الكتاب على Google Books
                    </a>
                  `
                : ""
        }

        ${
            borrowLink
                ? `
                    <a
                        class="borrow-book-button"
                        href="${escapeHTML(borrowLink)}"
                        target="_blank"
                        rel="noopener noreferrer">
                        📚 استعارة الكتاب من Open Library
                    </a>
                  `
                : ""
        }

        ${
            internetArchiveLink
                ? `
                    <a
                        class="external-preview-button"
                        href="${escapeHTML(internetArchiveLink)}"
                        target="_blank"
                        rel="noopener noreferrer">
                        📚 عرض النسخة على Internet Archive
                    </a>
                  `
                : ""
        }

        ${
            !internalSource && !previewLink && !borrowLink && !internetArchiveLink
                ? `
                    <p class="reading-notice">
                        لا توجد حاليًا نسخة رقمية مؤكدة للقراءة.
                        يمكنك زيارة مصدر الكتاب لمعرفة معلومات إضافية.
                    </p>
                  `
                : ""
        }

        ${
            primarySourceLink
                ? `
                    <a
                        href="${escapeHTML(primarySourceLink)}"
                        target="_blank"
                        rel="noopener noreferrer">
                        عرض صفحة المصدر
                    </a>
                  `
                : ""
        }

        <button
            type="button"
            id="popupAddToLibraryButton">
            ＋ أضف إلى مكتبتي
        </button>
    `;

    const readButton =
        document.getElementById("readBookButton");

    if (readButton) {
        readButton.addEventListener("click", function () {
            openBookInReader(book);
        });
    }

    const addButton =
        document.getElementById("popupAddToLibraryButton");

    if (addButton) {
        addButton.addEventListener("click", function () {
            addBookToLibrary(book);
        });
    }
}


// ========================================
// 14. Click Events
// ========================================

if (searchResults) {
    searchResults.addEventListener("click", function (event) {

        const button = event.target.closest(
            "button[data-action]"
        );

        if (!button) return;

        const action = button.dataset.action;
        const index = Number(button.dataset.index);

        if (!Number.isInteger(index) || index < 0) {
            return;
        }

        const book = displayedBooks[index];

        if (!book) return;

        if (action === "open") {
            openBookDetails(book);
        }

        if (action === "favorite") {
            toggleFavorite(book);
        }

        if (action === "library") {
            addBookToLibrary(book);
        }
    });
}


// ========================================
// 15. Personal Library Read Events
// ========================================

document.addEventListener("click", function (event) {

    const readButton = event.target.closest(
        '[data-action="read-library"]'
    );

    if (!readButton) return;

    const index = Number(readButton.dataset.index);

    if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= myBooks.length
    ) {
        return;
    }

    const book = myBooks[index];

    openBookInReader(book);
});


// ========================================
// 16. Initialize
// ========================================

displayBooks();


// ========================================
// END OF NOVELIA MAIN JAVASCRIPT
// ========================================