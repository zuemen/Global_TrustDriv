from .vaultsage import DEMO_LABEL


# 與 services/trustEngine.js 相同：沒有任何查驗可以支撐分數或等級，一律回 None 並附標示。
def calculate_credibility() -> dict:
    return {"score": None, "level": DEMO_LABEL, "ial": None}


def evaluate_advantage() -> dict:
    return {"stars": None, "analysis": DEMO_LABEL}
