from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import Category, Product


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ['id', 'name', 'description']


class ProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = [
            'id',
            'code',
            'name',
            'description',
            'price',
            'stock',
            'category',
            'is_available',
        ]


class CurrentUserSerializer(serializers.ModelSerializer):
    roles = serializers.SlugRelatedField(
        source='groups',
        many=True,
        read_only=True,
        slug_field='name',
    )

    class Meta:
        model = get_user_model()
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'roles']
