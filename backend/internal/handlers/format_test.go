package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestFormatChecksQuoteAtReportedLocation(t *testing.T) {
	gateway := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request openAIChatRequest
		if json.NewDecoder(r.Body).Decode(&request) != nil || len(request.Messages) != 2 || !strings.Contains(request.Messages[1].Content, "Bab 3 Metode") {
			t.Error("naskah belum diteruskan")
		}
		reply := `{"findings":[{"location":2,"quote":"Bab 3 Metode","issue":"Urutan","fix":"Periksa bab 2"},{"location":1,"quote":"Bab 3 Metode","issue":"Salah lokasi","fix":"Periksa"}]}`
		json.NewEncoder(w).Encode(gin.H{"choices": []gin.H{{"message": gin.H{"content": reply}}}})
	}))
	defer gateway.Close()
	t.Setenv("AI_GATEWAY_URL", gateway.URL)
	t.Setenv("AI_GATEWAY_KEY", "fixture")
	router := gin.New()
	router.POST("/ai/format", AIHandler{}.CheckFormatAI)
	body := `{"scheme":"PKM-RE","sections":[{"location":1,"text":"Bab 1 Pendahuluan"},{"location":2,"text":"Bab 3 Metode"}]}`
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost, "/ai/format", strings.NewReader(body)))
	var response struct {
		Data struct {
			Findings   []formatFinding
			Unverified int
		}
	}
	if json.Unmarshal(recorder.Body.Bytes(), &response) != nil || len(response.Data.Findings) != 1 || response.Data.Findings[0].Location != 2 || response.Data.Unverified != 1 {
		t.Fatal(recorder.Body.String())
	}
}
