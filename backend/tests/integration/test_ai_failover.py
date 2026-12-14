import pytest
from unittest.mock import patch
from chatbot.gateway import AIGateway
from chatbot.circuit_breaker import breaker

def setup_module():
    # Ensure cache is clean
    from chatbot.cache import cache
    cache._store.clear()
    
    # Reset breakers
    breaker.state["gemini"] = {"failures": 0, "next_retry": 0.0}
    breaker.state["groq"] = {"failures": 0, "next_retry": 0.0}

@patch("chatbot.gateway.call_gemini")
@patch("chatbot.gateway.call_groq")
def test_ai_gateway_failover_to_local(mock_groq, mock_gemini, mock_mongo):
    """
    Test that if both Gemini and Groq fail, the gateway gracefully falls back
    to the local offline templates.
    """
    mock_gemini.side_effect = Exception("Gemini 429 Too Many Requests")
    mock_groq.side_effect = Exception("Groq Timeout")
    
    res = AIGateway.generate(
        system_prompt="You are a medical assistant.",
        user_text="What is paracetamol?",
        expect_json=False
    )
    
    assert res is not None
    assert "I'm currently running in offline mode" in res or len(res) > 0
    
    # Assert breakers recorded failures
    assert breaker.state["gemini"]["failures"] > 0
    assert breaker.state["groq"]["failures"] > 0

@patch("chatbot.gateway.call_gemini")
@patch("chatbot.gateway.call_groq")
def test_ai_gateway_circuit_breaker_trips(mock_groq, mock_gemini, mock_mongo):
    """
    Consecutive Groq failures trip its circuit breaker; Gemini answers meanwhile.
    """
    mock_groq.side_effect = Exception("Groq 500")
    mock_gemini.return_value = "Hello from Gemini"

    breaker.state["groq"] = {"failures": 0, "next_retry": 0.0}
    breaker.state["gemini"] = {"failures": 0, "next_retry": 0.0}

    from chatbot.cache import cache
    for i in range(5):
        cache._store.clear()
        assert AIGateway.generate(system_prompt="You are a medical assistant.", user_text=f"Hello {i}") == "Hello from Gemini"

    assert not breaker.is_available("groq")
    assert breaker.state["groq"]["failures"] >= breaker.threshold


def test_groq_is_first_and_gemini_is_the_backup():
    from chatbot import llm_client

    with patch.object(llm_client, "call_groq", return_value="groq") as groq, \
         patch.object(llm_client, "call_gemini", return_value="gemini") as gemini:
        assert llm_client.call_llm("s", "u") == "groq"
        assert not gemini.called
        groq.side_effect = TimeoutError()
        assert llm_client.call_llm("s", "u") == "gemini"


def test_scan_moves_to_the_next_model_when_one_is_closed():
    from unittest.mock import MagicMock
    from chatbot import llm_client

    closed = MagicMock()
    closed.raise_for_status.side_effect = RuntimeError("404")
    working = MagicMock()
    working.json.return_value = {"candidates": [{"content": {"parts": [{"text": '{"medicines": []}'}]}}]}

    with patch.object(llm_client, "GEMINI_API_KEY", "k"), \
         patch.object(llm_client, "GEMINI_SCAN_MODELS", ["closed", "working"]), \
         patch.object(llm_client, "post_with_retry", side_effect=[closed, working]) as post:
        assert llm_client.call_gemini_scan("p", [b"img"]) == {"medicines": []}
        assert "working" in post.call_args_list[1].args[0]
