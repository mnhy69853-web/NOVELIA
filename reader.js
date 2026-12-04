// ======================================
// NOVELIA BOOK READER
// ======================================


// ======================================
// 1. Elements
// ======================================

const bookViewer = document.getElementById("bookViewer");
const bookTitle = document.getElementById("bookTitle");
const bookAuthor = document.getElementById("bookAuthor");
const progressText = document.getElementById("readingProgress");

const themeButton = document.getElementById("readerThemeToggle");
const increaseButton = document.getElementById("increaseFont");
const decreaseButton = document.getElementById("decreaseFont");
const fontSelect = document.getElementById("fontFamily");

const bookmarkButton = document.getElementById("bookmarkButton");
const showBookmarksButton = document.getElementById("showBookmarksButton");

const savedBookmarksPanel = document.getElementById("savedBookmarksPanel");
const savedBookmarksList = document.getElementById("savedBookmarksList");

const readerControls = document.querySelector(".reader-controls");


// ======================================
// 2. Reader Variables
// ======================================

let currentPDF = null;
let currentPage = 1;
let pdfScale = 1.2;

let currentEPUB = null;
let epubRendition = null;
let epubFontSize = 100;

let currentBookKey = "novelia-book";
let currentBookType = null;

let currentEPUBLocation = null;
let pdfRenderTask = null;
let readerRequestId = 0;


// ======================================
// 3. Get Selected Book
// ======================================

let selectedBook = null;

const selectedBookData =
    sessionStorage.getItem("noveliaSelectedBook");

if (selectedBookData) {
    try {
        selectedBook = JSON.parse(selectedBookData);
    } catch (error) {
        console.error("تعذر قراءة بيانات الكتاب:", error);
    }
}

// ======================================
// 3.1 IndexedDB - Get Uploaded Book
// ======================================

function getUploadedBookFromDB(fileId) {
    return new Promise((resolve, reject) => {

        const request = indexedDB.open("noveliaBooksDB", 1);

        request.onerror = () => {
            reject(new Error("تعذر فتح قاعدة بيانات الكتب."));
        };

        request.onsuccess = () => {

            const db = request.result;

            if (!db.objectStoreNames.contains("uploadedBooks")) {
                db.close();
                reject(new Error("مخزن الكتب غير موجود."));
                return;
            }

            const transaction = db.transaction(
                ["uploadedBooks"],
                "readonly"
            );

            const store = transaction.objectStore("uploadedBooks");

            const getRequest = store.get(fileId);

            getRequest.onsuccess = () => {
                const record = getRequest.result;
                db.close();

                if (!record) {
                    reject(new Error("الكتاب غير موجود في المكتبة."));
                    return;
                }

                resolve(record);
            };

            getRequest.onerror = () => {
                db.close();
                reject(new Error("تعذر استرجاع ملف الكتاب."));
            };
        };
    });
}
// ======================================
// 4. Helper Functions
// ======================================

function getSafeLink(link) {

    if (!link || typeof link !== "string") {
        return "";
    }

    try {
        const url = new URL(link);

        return url.protocol === "https:"
            ? url.href
            : "";

    } catch (error) {
        return "";
    }
}


function showMessage(message) {

    if (!bookViewer) return;

    bookViewer.innerHTML = "";

    const paragraph = document.createElement("p");
    paragraph.textContent = message;

    bookViewer.appendChild(paragraph);
}


function createExternalLink(link, text) {

    const safeLink = getSafeLink(link);

    if (!safeLink) return null;

    const anchor = document.createElement("a");

    anchor.href = safeLink;
    anchor.textContent = text;

    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";

    anchor.style.display = "inline-block";
    anchor.style.marginTop = "15px";

    return anchor;
}


function getBookmarks() {

    try {

        const saved = localStorage.getItem(
            "noveliaBookmarks-" + currentBookKey
        );

        const parsed = saved ? JSON.parse(saved) : [];

        return Array.isArray(parsed) ? parsed : [];

    } catch (error) {

        console.error("تعذر قراءة العلامات المرجعية:", error);

        return [];
    }
}


function saveBookmarks(bookmarks) {

    try {

        localStorage.setItem(
            "noveliaBookmarks-" + currentBookKey,
            JSON.stringify(bookmarks)
        );

        return true;

    } catch (error) {

        console.error("تعذر حفظ العلامة المرجعية:", error);

        return false;
    }
}


// ======================================
// 5. Bookmark Controls
// ======================================

function updateBookmarkButton() {

    if (!bookmarkButton) return;

    const canBookmark =
        Boolean(currentPDF || epubRendition);

    bookmarkButton.disabled = !canBookmark;

    bookmarkButton.textContent = canBookmark
        ? "🔖 حفظ علامة القراءة"
        : "🔖 العلامات غير متاحة لهذا المصدر";

    if (showBookmarksButton) {
        showBookmarksButton.disabled = !canBookmark;
    }
}


function renderBookmarksPanel() {

    if (!savedBookmarksPanel || !savedBookmarksList) {
        return;
    }

    const bookmarks = getBookmarks();

    savedBookmarksList.innerHTML = "";

    if (bookmarks.length === 0) {

        savedBookmarksList.innerHTML =
            "<p>لا توجد علامات محفوظة لهذا الكتاب حتى الآن.</p>";

        return;
    }

    bookmarks.forEach(function (bookmark, index) {

        const item = document.createElement("div");

        item.className = "saved-bookmark-item";

        const openButton = document.createElement("button");

        openButton.type = "button";
        openButton.className = "saved-bookmark-open";

        openButton.textContent =
            bookmark.type === "pdf"
                ? `فتح الصفحة ${bookmark.page}`
                : `فتح موضع القراءة ${index + 1}`;

        openButton.addEventListener("click", function () {
            openSavedBookmark(index);
        });


        const deleteButton = document.createElement("button");

        deleteButton.type = "button";
        deleteButton.className = "saved-bookmark-delete";

        deleteButton.textContent = "حذف";

        deleteButton.addEventListener("click", function () {
            deleteBookmark(index);
        });


        item.appendChild(openButton);
        item.appendChild(deleteButton);

        savedBookmarksList.appendChild(item);
    });
}


function toggleBookmarksPanel() {

    if (!savedBookmarksPanel) return;

    const isHidden = savedBookmarksPanel.hidden;

    if (isHidden) {
        renderBookmarksPanel();
    }

    savedBookmarksPanel.hidden = !isHidden;
}


function deleteBookmark(index) {

    const bookmarks = getBookmarks();

    if (index < 0 || index >= bookmarks.length) {
        return;
    }

    bookmarks.splice(index, 1);

    if (saveBookmarks(bookmarks)) {

        renderBookmarksPanel();

        alert("تم حذف العلامة المرجعية.");

    }
}


function openSavedBookmark(index) {

    const bookmarks = getBookmarks();

    const bookmark = bookmarks[index];

    if (!bookmark) return;


    if (bookmark.type === "pdf" && currentPDF) {

        currentPage = bookmark.page;

        renderPDFPage();

    } else if (
        bookmark.type === "epub" &&
        epubRendition
    ) {

        epubRendition.display(bookmark.cfi);

    } else {

        alert("تعذر فتح العلامة المحفوظة.");

        return;
    }

    if (savedBookmarksPanel) {
        savedBookmarksPanel.hidden = true;
    }
}


if (showBookmarksButton) {

    showBookmarksButton.addEventListener(
        "click",
        toggleBookmarksPanel
    );
}


// ======================================
// 6. File Picker and Navigation
// ======================================

let filePicker = document.getElementById("bookFileInput");

if (!filePicker && readerControls) {

    filePicker = document.createElement("input");

    filePicker.type = "file";
    filePicker.accept = ".pdf,.epub";
    filePicker.id = "bookFileInput";

    filePicker.style.display = "block";
    filePicker.style.margin = "10px auto";
    filePicker.style.maxWidth = "90%";

    readerControls.prepend(filePicker);
}


let pageControls = document.querySelector(".page-controls");

if (!pageControls && readerControls) {

    pageControls = document.createElement("div");

    pageControls.className = "page-controls";

    pageControls.innerHTML = `
        <button id="previousPage">السابق</button>
        <span id="pageNumber">الصفحة 1</span>
        <button id="nextPage">التالي</button>
    `;

    readerControls.after(pageControls);
}


const previousButton = document.getElementById("previousPage");
const nextButton = document.getElementById("nextPage");
const pageNumber = document.getElementById("pageNumber");


// ======================================
// 7. Reset Reader
// ======================================

function resetReader() {

    readerRequestId++;

    if (pdfRenderTask) {

        try {
            pdfRenderTask.cancel();
        } catch (error) {
            // تجاهل خطأ إلغاء الرسم
        }

        pdfRenderTask = null;
    }

    if (epubRendition) {

        try {
            epubRendition.destroy();
        } catch (error) {
            console.error(error);
        }
    }

    currentPDF = null;
    currentEPUB = null;
    epubRendition = null;

    currentEPUBLocation = null;
    currentBookType = null;

    if (savedBookmarksPanel) {
        savedBookmarksPanel.hidden = true;
    }

    updateBookmarkButton();
}


// ======================================
// 8. Theme Toggle
// ======================================

function applyReaderTheme(theme) {

    const isDark = theme === "dark";

    document.body.classList.toggle(
        "dark-mode",
        isDark
    );

    if (themeButton) {

        themeButton.textContent = isDark
            ? "☀️ الوضع الفاتح"
            : "🌙 الوضع الداكن";
    }
}


const savedTheme =
    localStorage.getItem("theme") ||
    localStorage.getItem("readerTheme") ||
    "light";

applyReaderTheme(savedTheme);


if (themeButton) {

    themeButton.addEventListener("click", function () {

        const isDark =
            !document.body.classList.contains("dark-mode");

        const theme = isDark ? "dark" : "light";

        applyReaderTheme(theme);

        localStorage.setItem("theme", theme);
        localStorage.setItem("readerTheme", theme);

    });
}


// ======================================
// 9. Load Local File
// ======================================

if (filePicker) {

    filePicker.addEventListener("change", async function () {

        const file = filePicker.files[0];

        if (!file) return;

        const extension =
            file.name.split(".").pop().toLowerCase();

        if (!["pdf", "epub"].includes(extension)) {

            alert("من فضلك اختر ملف PDF أو EPUB");

            filePicker.value = "";

            return;
        }

        resetReader();

        currentBookKey =
            "local-" + file.name + "-" + file.size;

        bookTitle.textContent =
            file.name.replace(/\.(pdf|epub)$/i, "");

        bookAuthor.textContent = "قراءة داخل NOVELIA";

        showMessage("جاري فتح الكتاب...");

        currentBookType = extension;

        try {

            const arrayBuffer = await file.arrayBuffer();

            if (extension === "pdf") {
                await openPDF(arrayBuffer);
            } else {
                await openEPUB(arrayBuffer);
            }

            updateBookmarkButton();

        } catch (error) {

            console.error("Reader Error:", error);

            showMessage(
                "تعذر فتح الكتاب. تأكد من سلامة الملف وحاول مرة أخرى."
            );

        }
    });
}


// ======================================
// 10. Open PDF
// ======================================

async function openPDF(arrayBuffer) {

    if (!window.pdfjsLib) {
        throw new Error("PDF.js is not loaded");
    }

    pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

    currentPDF = await pdfjsLib.getDocument({
        data: arrayBuffer
    }).promise;

    const savedPage = Number(
        localStorage.getItem(
            "novelia-progress-" + currentBookKey
        )
    );

    currentPage =
        savedPage > 0 && savedPage <= currentPDF.numPages
            ? savedPage
            : 1;

    bookViewer.innerHTML = `
        <canvas id="pdfCanvas"></canvas>
    `;

    await renderPDFPage();
}


// ======================================
// 11. Render PDF Page
// ======================================

async function renderPDFPage() {

    if (!currentPDF) return;

    const page = await currentPDF.getPage(currentPage);

    const canvas = document.getElementById("pdfCanvas");

    if (!canvas) return;

    const context = canvas.getContext("2d");

    const viewport = page.getViewport({
        scale: pdfScale
    });

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    canvas.style.width = "100%";
    canvas.style.height = "auto";
    canvas.style.display = "block";
    canvas.style.margin = "auto";

    const renderTask = page.render({
        canvasContext: context,
        viewport: viewport
    });

    pdfRenderTask = renderTask;

    try {

        await renderTask.promise;

    } catch (error) {

        if (error.name !== "RenderingCancelledException") {
            throw error;
        }

        return;

    } finally {

        if (pdfRenderTask === renderTask) {
            pdfRenderTask = null;
        }
    }

    if (!currentPDF || currentPage > currentPDF.numPages) {
        return;
    }

    if (pageNumber) {

        pageNumber.textContent =
            `الصفحة ${currentPage} من ${currentPDF.numPages}`;
    }

    if (progressText) {

        const percentage = Math.round(
            (currentPage / currentPDF.numPages) * 100
        );

        progressText.textContent =
            `تقدم القراءة: ${percentage}%`;
    }

    localStorage.setItem(
        "novelia-progress-" + currentBookKey,
        currentPage
    );
}


// ======================================
// 12. Open EPUB
// ======================================

async function openEPUB(arrayBuffer) {

    if (typeof ePub !== "function") {
        throw new Error("EPUB.js is not loaded");
    }

    currentEPUB = ePub(arrayBuffer);

    bookViewer.innerHTML = `
        <div id="epubViewer"></div>
    `;

    epubRendition = currentEPUB.renderTo("epubViewer", {

        width: "100%",
        height: "650px",
        spread: "none"

    });

    const selectedFont = fontSelect?.value || "Arial";

    epubRendition.themes.default({

        body: {

            "font-family": selectedFont + ", sans-serif",
            "line-height": "1.9",
            "direction": "auto"

        }

    });

    epubRendition.themes.fontSize(
        epubFontSize + "%"
    );

    epubRendition.on("relocated", function (location) {

        if (!location || !location.start) return;

        currentEPUBLocation = location.start.cfi;

        localStorage.setItem(
            "novelia-progress-" + currentBookKey,
            currentEPUBLocation
        );

        const percentage = location.start.percentage;

        if (progressText && typeof percentage === "number") {

            progressText.textContent =
                `تقدم القراءة: ${Math.round(percentage * 100)}%`;
        }

        if (pageNumber) {
            pageNumber.textContent = "كتاب EPUB";
        }
    });

    await currentEPUB.ready;

    const savedLocation = localStorage.getItem(
        "novelia-progress-" + currentBookKey
    );

    if (
        savedLocation &&
        savedLocation.startsWith("epubcfi(")
    ) {

        await epubRendition.display(savedLocation);

    } else {

        await epubRendition.display();
    }
}


// ======================================
// 13. Page Navigation
// ======================================

if (previousButton) {

    previousButton.addEventListener("click", async function () {

        try {

            if (currentPDF && currentPage > 1) {

                currentPage--;

                await renderPDFPage();

            } else if (epubRendition) {

                await epubRendition.prev();
            }

        } catch (error) {

            console.error(error);
        }
    });
}


if (nextButton) {

    nextButton.addEventListener("click", async function () {

        try {

            if (
                currentPDF &&
                currentPage < currentPDF.numPages
            ) {

                currentPage++;

                await renderPDFPage();

            } else if (epubRendition) {

                await epubRendition.next();
            }

        } catch (error) {

            console.error(error);
        }
    });
}


// ======================================
// 14. Font Size Controls
// ======================================

if (increaseButton) {

    increaseButton.addEventListener("click", async function () {

        try {

            if (currentPDF) {

                pdfScale = Math.min(pdfScale + 0.15, 2.5);

                await renderPDFPage();

            } else if (epubRendition) {

                epubFontSize = Math.min(epubFontSize + 10, 200);

                epubRendition.themes.fontSize(
                    epubFontSize + "%"
                );
            }

        } catch (error) {

            console.error(error);
        }
    });
}


if (decreaseButton) {

    decreaseButton.addEventListener("click", async function () {

        try {

            if (currentPDF) {

                pdfScale = Math.max(pdfScale - 0.15, 0.6);

                await renderPDFPage();

            } else if (epubRendition) {

                epubFontSize = Math.max(epubFontSize - 10, 60);

                epubRendition.themes.fontSize(
                    epubFontSize + "%"
                );
            }

        } catch (error) {

            console.error(error);
        }
    });
}


// ======================================
// 15. Font Family
// ======================================

if (fontSelect) {

    fontSelect.addEventListener("change", function () {

        if (epubRendition) {

            epubRendition.themes.font(
                fontSelect.value
            );
        }
    });
}


// ======================================
// 16. Save Bookmark
// ======================================

if (bookmarkButton) {

    bookmarkButton.addEventListener("click", function () {

        let bookmarkLocation = null;

        if (currentPDF) {

            bookmarkLocation = {
                type: "pdf",
                page: currentPage
            };

        } else if (epubRendition && currentEPUBLocation) {

            bookmarkLocation = {
                type: "epub",
                cfi: currentEPUBLocation
            };

        } else {

            alert(
                "افتح كتاب PDF أو EPUB داخل القارئ أولًا لحفظ علامة القراءة."
            );

            return;
        }

        const bookmarks = getBookmarks();

        const alreadySaved = bookmarks.some(function (bookmark) {

            if (bookmarkLocation.type === "pdf") {

                return (
                    bookmark.type === "pdf" &&
                    bookmark.page === bookmarkLocation.page
                );
            }

            return (
                bookmark.type === "epub" &&
                bookmark.cfi === bookmarkLocation.cfi
            );
        });

        if (alreadySaved) {

            alert("هذا الموضع محفوظ بالفعل.");

            return;
        }

        bookmarks.push({

            ...bookmarkLocation,

            date: new Date().toISOString()

        });

        if (saveBookmarks(bookmarks)) {

            alert("تم حفظ علامة القراءة بنجاح!");

            renderBookmarksPanel();

            updateBookmarkButton();

        } else {

            alert("تعذر حفظ العلامة. قد تكون مساحة التخزين ممتلئة.");
        }
    });
}


// ======================================
// 17. Choose Best Available Source
// ======================================

function getBookSourceOptions(book) {

    if (!book) return [];

    return [
        book,
        ...(Array.isArray(book.sourceOptions)
            ? book.sourceOptions.filter(
                option => option && typeof option === "object"
            )
            : [])
    ];
}


function getReadableSource(book) {

    const options = getBookSourceOptions(book);


    // الأولوية الأولى: النسخة العامة الكاملة من Open Library

    const openLibraryFull = options.find(function (option) {

        return (
            option.source === "Open Library" &&
            option.ebookAccess === "public" &&
            Array.isArray(option.archiveIds) &&
            option.archiveIds.length > 0
        );
    });

    if (openLibraryFull) {

        return {
            type: "openlibrary",
            data: openLibraryFull
        };
    }


    // الأولوية الثانية: Google Books - قراءة كاملة

    const googleFull = options.find(function (option) {

        return (
            option.source === "Google Books" &&
            option.id &&
            option.embeddable === true &&
            option.viewability === "ALL_PAGES"
        );
    });

    if (googleFull) {

        return {
            type: "google",
            data: googleFull
        };
    }


    // الأولوية الثالثة: معاينة Google Books

    const googlePreview = options.find(function (option) {

        return (
            option.source === "Google Books" &&
            option.id &&
            option.embeddable === true &&
            option.viewability === "PARTIAL"
        );
    });

    if (googlePreview) {

        return {
            type: "google",
            data: googlePreview
        };
    }


    // الأولوية الرابعة: الاستعارة

    const borrowable = options.find(function (option) {

        return (
            option.source === "Open Library" &&
            option.ebookAccess === "borrowable" &&
            Array.isArray(option.archiveIds) &&
            option.archiveIds.length > 0
        );
    });

    if (borrowable) {

        return {
            type: "borrowable",
            data: borrowable
        };
    }


    return null;
}


// ======================================
// 18. Open Public Open Library Book
// ======================================

function openOpenLibraryBook(bookOption) {

    const archiveId = bookOption.archiveIds?.[0];

    if (!archiveId) {

        showMessage(
            "لا توجد نسخة قراءة متاحة لهذا الكتاب."
        );

        return;
    }

    const safeArchiveId = encodeURIComponent(archiveId);

    const readerURL =
        `https://archive.org/stream/${safeArchiveId}?ui=embed`;

    bookViewer.innerHTML = "";

    const iframe = document.createElement("iframe");

    iframe.src = readerURL;

    iframe.width = "100%";
    iframe.height = "700";

    iframe.style.border = "none";

    iframe.title = "قارئ Open Library";

    iframe.allowFullscreen = true;
    iframe.loading = "lazy";

    bookViewer.appendChild(iframe);

    if (progressText) {
        progressText.textContent = "تم فتح قارئ الكتاب.";
    }

    if (pageNumber) {
        pageNumber.textContent = "قارئ Open Library";
    }
}


// ======================================
// 19. Open Borrowable Open Library Book
// ======================================

function openBorrowableBook(bookOption) {

    showMessage(
        "هذا الكتاب يحتاج إلى استعارة من Open Library قبل قراءته. افتح صفحة الكتاب لإتمام الاستعارة."
    );

    const link = createExternalLink(
        bookOption.link || selectedBook?.link,
        "فتح صفحة الكتاب والاستعارة"
    );

    if (link) {
        bookViewer.appendChild(link);
    }
}


// ======================================
// 20. Open Google Books
// ======================================

function openGoogleBook(bookOption) {

    if (
        !bookOption.id ||
        !bookOption.embeddable ||
        !["PARTIAL", "ALL_PAGES"].includes(
            bookOption.viewability
        )
    ) {

        showMessage(
            "هذا الكتاب لا يدعم المعاينة داخل NOVELIA حاليًا."
        );

        const link = createExternalLink(
            bookOption.previewLink ||
            bookOption.webReaderLink ||
            bookOption.link,
            "فتح الكتاب في Google Books"
        );

        if (link) {
            bookViewer.appendChild(link);
        }

        return;
    }

    if (!window.google || !google.books) {

        showMessage(
            "تعذر تحميل قارئ Google Books. حاول تحديث الصفحة."
        );

        return;
    }

    bookViewer.innerHTML = `
        <div
            id="googleBooksViewer"
            style="width:100%; height:650px;">
        </div>
    `;

    const requestId = readerRequestId;

    google.books.load();

    google.books.setOnLoadCallback(function () {

        if (requestId !== readerRequestId) return;

        const viewerElement =
            document.getElementById("googleBooksViewer");

        if (!viewerElement) return;

        const viewer =
            new google.books.DefaultViewer(viewerElement);

        viewer.load(
            bookOption.id,

            function () {

                if (requestId !== readerRequestId) return;

                showMessage(
                    "تعذر عرض معاينة هذا الكتاب داخل NOVELIA."
                );

                const link = createExternalLink(
                    bookOption.previewLink ||
                    bookOption.webReaderLink ||
                    bookOption.link,
                    "فتح الكتاب في Google Books"
                );

                if (link) {
                    bookViewer.appendChild(link);
                }
            }
        );
    });
}


// ======================================
// 21. Open Selected Book
// Supports Uploaded PDF / EPUB + Online Books
// ======================================

async function openSelectedBook() {

    if (!selectedBook) {

        showMessage(
            "اختر كتابًا من صفحة المكتبة أو افتح ملف PDF أو EPUB من جهازك."
        );

        return;
    }

    resetReader();

    const requestId = readerRequestId;

    // ======================================
    // Book Information
    // ======================================

    bookTitle.textContent =
        selectedBook.title ||
        selectedBook.fileName ||
        "عنوان غير متاح";

    bookAuthor.textContent =
        selectedBook.author || "مؤلف غير معروف";


    // ======================================
    // 1. Uploaded Books
    // ======================================

    if (selectedBook.uploaded && selectedBook.fileId) {

        currentBookKey = "uploaded-" + selectedBook.fileId;

        showMessage("جاري استرجاع الكتاب من مكتبتك...");

        try {

            const record = await getUploadedBookFromDB(
                selectedBook.fileId
            );

            // التأكد أن المستخدم لم يفتح كتابًا آخر
            if (requestId !== readerRequestId) return;

            if (!record || !record.fileBlob) {
                throw new Error("ملف الكتاب غير موجود.");
            }

            const fileBlob = record.fileBlob;

            const fileName =
                selectedBook.fileName ||
                record.name ||
                "";

            const fileType =
                selectedBook.fileType ||
                record.type ||
                fileBlob.type ||
                "";

            const extension =
                fileName.split(".").pop().toLowerCase();

            const isPDF =
                extension === "pdf" ||
                fileType === "pdf" ||
                fileType === "application/pdf";

            const isEPUB =
                extension === "epub" ||
                fileType === "epub" ||
                fileType === "application/epub+zip";

            if (!isPDF && !isEPUB) {

                throw new Error(
                    "نوع الملف غير مدعوم. استخدم PDF أو EPUB."
                );
            }

            currentBookType = isPDF ? "pdf" : "epub";

            showMessage("جاري فتح الكتاب داخل NOVELIA...");

            const arrayBuffer = await fileBlob.arrayBuffer();

            if (requestId !== readerRequestId) return;

            if (isPDF) {

                await openPDF(arrayBuffer);

            } else {

                await openEPUB(arrayBuffer);

            }

            if (requestId !== readerRequestId) return;

            updateBookmarkButton();

            return;

        } catch (error) {

            console.error("Uploaded Book Error:", error);

            if (requestId !== readerRequestId) return;

            showMessage(
                "تعذر فتح الكتاب. تأكد أن الملف محفوظ بشكل صحيح وأنه من نوع PDF أو EPUB."
            );

            updateBookmarkButton();

            return;
        }
    }


    // ======================================
    // 2. Online Books
    // ======================================

    currentBookKey =
        "online-" +
        (selectedBook.source || "book") +
        "-" +
        (selectedBook.id || selectedBook.title || "unknown");

    const readerOption = getReadableSource(selectedBook);

    if (!readerOption) {

        showMessage(
            "لا توجد معاينة قراءة متاحة لهذا الكتاب حاليًا. يمكنك زيارة مصدره لمعرفة خيارات الإتاحة."
        );

        const link = createExternalLink(
            selectedBook.link,
            "زيارة مصدر الكتاب"
        );

        if (link) {
            bookViewer.appendChild(link);
        }

        updateBookmarkButton();

        return;
    }

    currentBookType = "online";

    if (readerOption.type === "google") {

        openGoogleBook(readerOption.data);

    } else if (readerOption.type === "openlibrary") {

        openOpenLibraryBook(readerOption.data);

    } else if (readerOption.type === "borrowable") {

        openBorrowableBook(readerOption.data);

    }

    updateBookmarkButton();
}


// ======================================
// 22. Initialize Reader
// ======================================

if (selectedBook) {

    openSelectedBook();

} else {

    showMessage(
        "اختر كتابًا من المكتبة أو حمّل ملف PDF أو EPUB من جهازك."
    );
}

updateBookmarkButton();