// ==========================================
// 1. Map Initialization & Boundaries
// ==========================================
const cameraFilterBounds = [
    [43.38, -79.80], 
    [43.85, -79.10]  
];

const mapViewBounds = [
    [43.20, -80.00], 
    [44.20, -78.90]  
];

const map = L.map('map-container', { 
    maxBounds: mapViewBounds, 
    maxBoundsViscosity: 1.0, 
    minZoom: 10,
    scrollWheelZoom: true 
}).setView([43.65, -79.38], 11);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { 
    attribution: '© OpenStreetMap' 
}).addTo(map);

const cameraIconDefault = L.divIcon({ 
    className: '', 
    html: '<div style="font-size: 14px; background: white; border-radius: 50%; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 5px rgba(0,0,0,0.4); border: 1px solid #666; cursor: pointer;">📷</div>', 
    iconSize: [26, 26], 
    iconAnchor: [13, 13] 
});

let allCameraData = []; 
let markersLayer = L.layerGroup().addTo(map);

// ==========================================
// 2. Traffic Cameras API
// ==========================================
async function loadCameras() {
    try {
        const url = encodeURIComponent('https://511on.ca/api/v2/get/cameras');
        const proxyUrl = 'https://corsproxy.io/?' + url;
        
        const response = await fetch(proxyUrl);
        const cameras = await response.json();

        allCameraData = cameras.filter(cam => 
            cam.Latitude >= cameraFilterBounds[0][0] && 
            cam.Latitude <= cameraFilterBounds[1][0] && 
            cam.Longitude >= cameraFilterBounds[0][1] && 
            cam.Longitude <= cameraFilterBounds[1][1]
        );

        buildDropdownUI(); 
        renderMarkers(allCameraData); 
    } catch (error) { 
        console.error("Failed to load cameras:", error); 
        document.getElementById('road-select').innerHTML = '<option>Data load failed</option>';
    }
}

function buildDropdownUI() {
    const select = document.getElementById('road-select');
    select.innerHTML = '<option value="ALL">Show All Roads</option>';
    
    [...new Set(allCameraData.map(c => c.Roadway).filter(Boolean))].sort().forEach(road => {
        const opt = document.createElement('option');
        opt.value = road; opt.textContent = road;
        select.appendChild(opt);
    });
    
    select.addEventListener('change', (e) => {
        renderMarkers(e.target.value === 'ALL' ? allCameraData : allCameraData.filter(cam => cam.Roadway === e.target.value));
    });
}

function renderMarkers(camerasToRender) {
    markersLayer.clearLayers(); 
    
    camerasToRender.forEach(cam => {
        const marker = L.marker([cam.Latitude, cam.Longitude], { icon: cameraIconDefault });
        let popupHTML = `<p class="popup-title">${cam.Location || cam.Roadway || "Unknown Location"}</p>`;
        
        if (cam.Views && cam.Views.length > 0 && cam.Views[0].Url) {
            popupHTML += `<img src="${cam.Views[0].Url}" class="popup-img" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" /><div class="popup-error">⚠️ Camera temporarily offline</div>`;
        } else {
            popupHTML += `<div style="color: #888; padding: 20px 0;"> No live view available for this location</div>`;
        }
        
        marker.bindPopup(popupHTML, { maxWidth: 320 });
        markersLayer.addLayer(marker); 
    });
}

// ==========================================
// 3. Carpool Lots API (Static Data)
// ==========================================
async function loadCarpoolLots() {
    try {
        const url = encodeURIComponent('https://511on.ca/api/v2/get/carpoollots');
        const proxyUrl = 'https://corsproxy.io/?' + url;
        
        const response = await fetch(proxyUrl);
        if (!response.ok) throw new Error("Network request failed");
        
        const lots = await response.json();
        
        const localLots = lots.filter(lot => {
            if (!lot.Latitude || !lot.Longitude) return false; 
            return lot.Latitude >= cameraFilterBounds[0][0] && 
                   lot.Latitude <= cameraFilterBounds[1][0] && 
                   lot.Longitude >= cameraFilterBounds[0][1] && 
                   lot.Longitude <= cameraFilterBounds[1][1];
        });

        if (localLots.length > 0) {
            renderLotCards(localLots, false);
        } else {
            renderLotCards(lots.slice(0, 20), true);
        }

    } catch (error) {
        console.warn("API connection failed, loading fallback data...", error);
        
        const mockData = [
            { Highway: "Hwy 401", LocationDescription: "Trafalgar Rd", Region: "Central", ParkingSpaces: "150", Lights: "Yes", Transit: "Yes" },
            { Highway: "Hwy 400", LocationDescription: "Major Mackenzie", Region: "Central", ParkingSpaces: "220", Lights: "Yes", Transit: "Yes" },
            { Highway: "QEW", LocationDescription: "Winston Churchill", Region: "Central", ParkingSpaces: "85", Lights: "No", Transit: "No" },
            { Highway: "Hwy 404", LocationDescription: "Elgin Mills", Region: "Central", ParkingSpaces: "300", Lights: "Yes", Transit: "Yes" }
        ];
        renderLotCards(mockData, true);
    }
}

function renderLotCards(dataList, isFallback) {
    const grid = document.getElementById('conditions-grid');
    grid.innerHTML = ''; 

    if (isFallback && dataList.length > 4) {
        const warningMsg = document.createElement('div');
        warningMsg.style.gridColumn = "1 / -1";
        warningMsg.style.textAlign = "center";
        warningMsg.style.color = "#0052cc";
        warningMsg.style.padding = "10px";
        warningMsg.innerHTML = " Note: Displaying alternative Ontario carpool lots due to regional data constraints.";
        grid.appendChild(warningMsg);
    }

    dataList.slice(0, 50).forEach(item => {
        const card = document.createElement('div');
        card.className = 'condition-card';

        const highway = item.Highway || 'Highway';
        const locDesc = item.LocationDescription || '';
        const name = `${highway} ${locDesc}`.trim();
        
        const region = item.Region || 'Ontario';
        const capacity = item.ParkingSpaces || 'Unknown';
        
        let features = [];
        if(item.Lights === 'Yes') features.push('Lighting');
        if(item.Transit === 'Yes') features.push('Transit Access');
        if(item.Bike === 'Yes') features.push('Bike Racks');
        
        const featureText = features.length > 0 ? `Features: ${features.join(', ')}.` : '';
        const enterFrom = item.EnterLotFrom ? `Entrance: ${item.EnterLotFrom}` : '';
        
        const finalDesc = `${featureText} ${enterFrom}`.trim() || 'Open 24/7, free of charge. First-come, first-served.';

        card.innerHTML = `
            <h3 class="road-name">${name}</h3>
            <div class="road-area">📍 Region: ${region}</div>
            
            <div class="status-badge">
                🚗 Total Capacity: ${capacity} spaces
            </div>
            
            <div class="road-desc">${finalDesc}</div>
        `;

        grid.appendChild(card);
    });
}

// ==========================================
// 4. App Initialization
// ==========================================
async function startApp() {
    await loadCameras(); 
    
    setTimeout(() => {
        loadCarpoolLots(); 
    }, 1000);
}

startApp();