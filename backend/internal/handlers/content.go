package handlers

import (
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"pkm-center/backend/internal/models"
)

type ContentHandler struct{ DB *gorm.DB }

type contentInput struct {
	Type         string `json:"type" binding:"required,oneof=news video gallery"`
	Title        string `json:"title" binding:"required,max=180"`
	Category     string `json:"category" binding:"max=80"`
	Description  string `json:"description" binding:"max=500"`
	Body         string `json:"body"`
	MediaURL     string `json:"mediaUrl"`
	ThumbnailURL string `json:"thumbnailUrl"`
	Color        string `json:"color" binding:"omitempty,oneof=gold blue red green"`
}

// validMediaURL menerima tautan http(s) lengkap atau berkas hasil unggahan ("/uploads/...").
func validMediaURL(value string) bool {
	value = strings.TrimSpace(value)
	if value == "" || strings.HasPrefix(value, "/uploads/") {
		return true
	}
	u, err := url.ParseRequestURI(value)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != ""
}

func (in contentInput) mediaError() string {
	if !validMediaURL(in.MediaURL) {
		return "URL media tidak valid. Gunakan tautan https://... atau unggah file."
	}
	if !validMediaURL(in.ThumbnailURL) {
		return "URL gambar tidak valid. Gunakan tautan https://... atau unggah file."
	}
	return ""
}

// Upload menyimpan gambar konten (sampul berita, thumbnail video, foto galeri) dari panel admin
// dan mengembalikan tautan relatif "/uploads/content/..." untuk diisikan ke formulir konten.
func (h ContentHandler) Upload(c *gin.Context) {
	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Pilih file gambar terlebih dahulu"})
		return
	}
	const maxBytes = 5 << 20 // 5 MB
	if file.Size > maxBytes {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{"message": "Ukuran gambar maksimal 5 MB"})
		return
	}
	ext := strings.ToLower(filepath.Ext(file.Filename))
	allowed := map[string]bool{".jpg": true, ".jpeg": true, ".png": true, ".webp": true, ".gif": true}
	if !allowed[ext] {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Format gambar harus JPG, PNG, WEBP, atau GIF"})
		return
	}
	// Periksa isi berkas, bukan hanya ekstensinya.
	src, err := file.Open()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "File tidak bisa dibaca"})
		return
	}
	head := make([]byte, 512)
	n, _ := src.Read(head)
	src.Close()
	if !strings.HasPrefix(http.DetectContentType(head[:n]), "image/") {
		c.JSON(http.StatusBadRequest, gin.H{"message": "File yang dipilih bukan gambar"})
		return
	}
	dir := os.Getenv("UPLOAD_DIR")
	if dir == "" {
		dir = "uploads"
	}
	dir = filepath.Join(dir, "content")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyiapkan penyimpanan gambar"})
		return
	}
	stored := uuidV4() + ext
	if err := c.SaveUploadedFile(file, filepath.Join(dir, stored)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyimpan gambar"})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"data": gin.H{"url": "/uploads/content/" + stored, "name": file.Filename, "size": file.Size}})
}

func (h ContentHandler) ListPublic(c *gin.Context) {
	contentType := c.Query("type")
	query := h.DB.Order("published_at desc")
	if contentType != "" {
		query = query.Where("type = ?", contentType)
	}
	var items []models.Content
	if err := query.Find(&items).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memuat konten"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": items})
}

func (h ContentHandler) GetPublic(c *gin.Context) { h.getByID(c) }

func (h ContentHandler) ListAdmin(c *gin.Context) { h.ListPublic(c) }

func (h ContentHandler) Create(c *gin.Context) {
	var input contentInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Data konten belum valid"})
		return
	}
	if msg := input.mediaError(); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": msg})
		return
	}
	if input.Color == "" {
		input.Color = "gold"
	}
	item := models.Content{Type: input.Type, Title: input.Title, Category: input.Category, Description: input.Description, Body: input.Body, MediaURL: input.MediaURL, ThumbnailURL: input.ThumbnailURL, Color: input.Color, PublishedAt: time.Now()}
	if err := h.DB.Create(&item).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyimpan konten"})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"data": item})
}

func (h ContentHandler) Update(c *gin.Context) {
	item, ok := h.find(c)
	if !ok {
		return
	}
	var input contentInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Data konten belum valid"})
		return
	}
	if msg := input.mediaError(); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": msg})
		return
	}
	if input.Color == "" {
		input.Color = "gold"
	}
	item.Type, item.Title, item.Category, item.Description, item.Body, item.MediaURL, item.ThumbnailURL, item.Color = input.Type, input.Title, input.Category, input.Description, input.Body, input.MediaURL, input.ThumbnailURL, input.Color
	if err := h.DB.Save(&item).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memperbarui konten"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": item})
}

func (h ContentHandler) Delete(c *gin.Context) {
	item, ok := h.find(c)
	if !ok {
		return
	}
	if err := h.DB.Delete(&item).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menghapus konten"})
		return
	}
	c.Status(http.StatusNoContent)
}

func (h ContentHandler) getByID(c *gin.Context) {
	item, ok := h.find(c)
	if ok {
		c.JSON(http.StatusOK, gin.H{"data": item})
	}
}
func (h ContentHandler) find(c *gin.Context) (models.Content, bool) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "ID tidak valid"})
		return models.Content{}, false
	}
	var item models.Content
	if err := h.DB.First(&item, uint(id)).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Konten tidak ditemukan"})
		return models.Content{}, false
	}
	return item, true
}
