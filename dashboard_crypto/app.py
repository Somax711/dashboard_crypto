from flask import Flask, render_template, jsonify, request
import requests
import pandas as pd
from datetime import datetime
from sklearn.linear_model import LinearRegression
import numpy as np

app = Flask(__name__)

# ---------------- Configuración de monedas ----------------
COINS = {
    "bitcoin": "Bitcoin (BTC)",
    "ethereum": "Ethereum (ETH)",
    "cardano": "Cardano (ADA)",
    "solana": "Solana (SOL)",
    "binancecoin": "BNB",
    "dogecoin": "Dogecoin (DOGE)"
}

# ---------------- Función para obtener precios actuales ----------------
def get_crypto_data(ids, vs_currency="usd"):
    url = "https://api.coingecko.com/api/v3/simple/price"
    params = {
        "ids": ids,
        "vs_currencies": vs_currency,
        "include_24hr_change": "true",
        "include_24hr_vol": "true",
        "include_market_cap": "true"
    }
    try:
        r = requests.get(url, params=params, timeout=10)
        r.raise_for_status()
        data = r.json()

        # Colores dinámicos según cambio 24h
        for coin in data:
            change_key = f"{vs_currency}_24h_change"
            change = data[coin].get(change_key)
            if change is None:
                data[coin]["color"] = "text-secondary"
            elif change >= 0:
                data[coin]["color"] = "text-success"
            else:
                data[coin]["color"] = "text-danger"
        return data
    except requests.RequestException:
        return {}

# ---------------- Función para obtener histórico y predicciones ----------------
def get_predictions(coin_id="bitcoin", vs_currency="usd", days_history=30, days_ahead=7):
    url = f"https://api.coingecko.com/api/v3/coins/{coin_id}/market_chart"
    params = {"vs_currency": vs_currency, "days": days_history}
    try:
        r = requests.get(url, params=params, timeout=10)
        r.raise_for_status()
        data = r.json()
        df = pd.DataFrame(data["prices"], columns=["timestamp", "price"])
        df["date"] = pd.to_datetime(df["timestamp"], unit="ms")
        df = df[["date", "price"]]

        # Entrenar regresión lineal
        df["date_ordinal"] = df["date"].map(datetime.toordinal)
        X = df[["date_ordinal"]].values
        y = df["price"].values
        model = LinearRegression()
        model.fit(X, y)

        # Predecir próximos días
        last_date = df["date"].max()
        future_dates = [last_date + pd.Timedelta(days=i) for i in range(1, days_ahead+1)]
        X_future = np.array([d.toordinal() for d in future_dates]).reshape(-1,1)
        y_pred = model.predict(X_future)
        pred_df = pd.DataFrame({"date": [d.strftime("%Y-%m-%d") for d in future_dates],
                                "predicted_price": y_pred})
        return pred_df.to_dict(orient="records")
    except:
        return []

# ---------------- Rutas Flask ----------------
@app.route("/")
def index():
    return render_template("index.html", coins=COINS)

@app.route("/data")
def data():
    ids = request.args.get("ids", "bitcoin,ethereum,cardano")
    vs_currency = request.args.get("vs_currency", "usd").lower()
    if vs_currency not in ("usd", "clp"):
        vs_currency = "usd"

    selected_ids = ids.split(",")
    current_data = get_crypto_data(ids, vs_currency)

    # Predicciones solo para la primera moneda seleccionada
    predictions = {}
    if selected_ids:
        predictions[selected_ids[0]] = get_predictions(selected_ids[0], vs_currency)

    # DEBUG: imprimir en consola para ver si funciona
    print("Current data:", current_data)
    print("Predictions:", predictions)

    return jsonify({"current": current_data, "predictions": predictions})

if __name__ == "__main__":
    app.run(debug=True)
