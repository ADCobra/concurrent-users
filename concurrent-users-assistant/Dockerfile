FROM python:3.13-slim
WORKDIR /app
# Which provider's package to install: anthropic, openai or google.
ARG PROVIDERS=anthropic,openai,google
COPY pyproject.toml ./
COPY assistant ./assistant
RUN pip install --no-cache-dir ".[$PROVIDERS]"
USER nobody
ENV HOST=0.0.0.0
EXPOSE 5000
CMD ["python", "-m", "assistant"]
